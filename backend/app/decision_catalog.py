"""Cor das variantes do catálogo com semáforo (arquivo 02, seção 2).

Ordem:
 1. Modo do dia ("parar" e "emergência" bloqueiam tudo; "leve" e "não avaliado"
    deixam só os verdes; "leve para pernas" tira os amarelos de perna).
    Nenhuma liberação passa por cima disso.
 2. Restrição pessoal vigente (o aluno pode restringir, nunca afrouxar).
 3. Decisão do profissional registrada (nome, data, validade) substitui a cor do catálogo.
 4. Sem decisão do profissional: a mais restritiva entre catálogo, diagnóstico (D1–D6)
    e aparelho da academia atual.
Faltou resposta ou dado: não avaliado, nunca "sem sintomas".
"""
from __future__ import annotations

from datetime import timedelta

from .decision import (
    DAY_MODES,
    Decision,
    PatientContext,
    clearance_source_label,
    dose_exceeds,
    fmt_date,
    limits_text,
    restriction_matches,
    restriction_source_label,
    stop_decision,
)
from .models import ExerciseVariant, PlanItem
from .semaforo import COLOR_STATE, LEG_GROUPS, RANK

KNEE_LIGAMENT_ITEMS = {"extensora_isometrica_60", "extensora_90_45", "cadeira_flexora"}
KNEELING_SWAPS = {"bird_dog": "dead_bug", "prancha_lateral_joelhos": "prancha_lateral_parede"}

PHASE_LABEL = {"2": "fase 2", "3": "fase 3", "medico": "liberação explícita"}


def catalog_source_label(v: ExerciseVariant) -> str:
    srcs = ", ".join(v.sources or [])
    return f"Catálogo ALN · fontes {srcs} · aguardando confirmação do profissional" if srcs else "Catálogo ALN · aguardando confirmação do profissional"


def professional_clearance(ctx: PatientContext, v: ExerciseVariant):
    c = ctx.clearances.get(v.id)
    if c is None or c.status != "active" or c.source != "professional_review":
        return None
    if c.valid_from and c.valid_from > ctx.today:
        return None
    if c.valid_until and c.valid_until < ctx.today:
        return None  # vencida: a cor volta a ser a do catálogo (cenário 14)
    return c


def diagnosis_rule(ctx: PatientContext, v: ExerciseVariant) -> tuple[str, str, str, list, list] | None:
    """(estado, código, texto, fontes, trocas) da regra de diagnóstico mais restritiva, ou None."""
    prof = ctx.profile
    found: list[tuple[str, str, str, list, list]] = []
    ligament = prof.get("knee_ligament") or "nao_informado"
    if v.id in KNEE_LIGAMENT_ITEMS:
        if ligament == "lcp":
            found.append(("red", "D1", "Com o cruzado posterior, este exercício fica para depois, até o profissional liberar.", ["E10", "CT"], list(v.swaps or [])))
        elif ligament in ("nao_informado", "", None):
            found.append(("yellow", "D5", "Falta saber qual é o ligamento ou o tendão do joelho. Pergunta pendente para o profissional.", ["CT"], []))
    if ligament == "tendao" and v.id == "extensora_90_45":
        started = ctx.isometric_started_on()
        if started is None or started > ctx.today - timedelta(days=7):
            found.append(("yellow_block", "D3", "Comece pela extensora parada a 60°. Só avança com dor até 3 e pelo menos 1 semana na etapa.", ["E15"], ["extensora_isometrica_60"]))
    if prof.get("kneeling_pain") and v.id in KNEELING_SWAPS:
        found.append(("red", "D4", "Ajoelhar dói: use a versão sem apoio no joelho.", ["CT", "E22"], [KNEELING_SWAPS[v.id]]))
    if not found:
        return None
    order = {"yellow": 1, "yellow_block": 2, "red": 3}
    return max(found, key=lambda f: order[f[0]])


def decide_catalog(ctx: PatientContext, v: ExerciseVariant, item: PlanItem | None = None, plan_level: bool = False) -> Decision:
    mode = ctx.day_mode
    swaps = list(v.swaps or [])
    base_common = dict(limit=v.limit_text, swaps=swaps, day_mode=mode)

    # 1. Modo do dia
    if not plan_level:
        if ctx.hold is not None:
            return Decision(
                state="hold", reason_code="SAFETY_HOLD", label="Pausa por sintomas", detail=ctx.hold.instruction,
                color_source="modo_do_dia", sources=["E21"], **base_common,
            )
        if mode == "parar":
            d = stop_decision(ctx)
            d.limit, d.swaps = v.limit_text, swaps
            return d

    # 2. Restrição pessoal vigente
    for r in ctx.restrictions:
        if restriction_matches(r, v):
            return Decision(
                state="red", reason_code="RESTRICTED", label=r.label, detail=r.reason, source=r.source,
                source_label=restriction_source_label(r), restriction_id=r.id, color_source="restricao",
                sources=list(v.sources or []), **base_common,
            )

    # 3. Decisão do profissional
    c = professional_clearance(ctx, v)
    if c is not None:
        common = dict(
            source=c.source, source_label=clearance_source_label(c), conditions=c.conditions,
            valid_until=c.valid_until.isoformat() if c.valid_until else None, clearance_id=c.id,
            color_source="profissional", sources=list(v.sources or []), **base_common,
        )
        if item is not None:
            exceeded = dose_exceeds(item, c)
            if exceeded:
                return Decision(
                    state="yellow", reason_code="DOSE_ABOVE_LIMIT", label="Dose acima do limite liberado",
                    detail=f"O plano pede mais {exceeded} do que a liberação permite ({limits_text(c)}). Peça revisão antes de aumentar.",
                    **common,
                )
        rv = ctx.reviews.get(v.id)
        if rv is not None:
            return Decision(state="yellow", reason_code="REVIEW_PENDING", label="Aguardando revisão", detail=rv.message, review_id=rv.id, **common)
        if not plan_level and mode in ("leve", "nao_avaliado"):
            # Liberação individual é verde: segue permitida nos modos que deixam só os verdes.
            pass
        limits = limits_text(c)
        until = f" Vale até {fmt_date(c.valid_until)}." if c.valid_until else ""
        return Decision(
            state="green", reason_code="PRO_APPROVED", label=c.conditions or "Liberado pelo profissional",
            detail=("Liberado nas condições registradas" + (f": {limits}." if limits else ".")) + until,
            can_start=True, **common,
        )

    # 4. Mais restritiva entre catálogo, diagnóstico e aparelho
    state = COLOR_STATE.get(v.base_color or "amarelo", "yellow")
    code, label, detail, color_source = "CATALOG", "", v.reason or "", "catalogo"
    sources = list(v.sources or [])
    blocking_yellow = False
    diag = diagnosis_rule(ctx, v)
    if diag is not None:
        dstate, dcode, dtext, dsources, dswaps = diag
        drank = {"yellow": 1, "yellow_block": 1, "red": 2}[dstate]
        if drank > RANK[state] or (dstate == "yellow_block" and state != "red"):
            state = "red" if dstate == "red" else "yellow"
            blocking_yellow = dstate == "yellow_block"
            code, detail, color_source = f"DIAG_{dcode}", dtext, "diagnostico"
            sources = sorted(set(sources) | set(dsources))
            swaps = [s for s in dswaps if s != v.id] + [s for s in swaps if s not in dswaps]
        elif dstate == "yellow" and state == "yellow":
            detail = f"{detail} {dtext}".strip()
            sources = sorted(set(sources) | set(dsources))
    availability = ctx.equipment.get(v.id)
    if availability in ("unavailable", "different") and state != "red":
        state = "yellow"
        blocking_yellow = blocking_yellow or availability == "unavailable"
        code = "EQUIPMENT_UNAVAILABLE" if availability == "unavailable" else "EQUIPMENT_DIFFERENT"
        detail = (
            "Aparelho indisponível nesta academia. Veja os substitutos." if availability == "unavailable"
            else "Modelo diferente nesta academia: confirme a regulagem antes de iniciar."
        )
        color_source = "aparelho"

    common = dict(
        source="catalog", source_label=catalog_source_label(v), color_source=color_source, sources=sources,
        limit=v.limit_text, swaps=swaps, day_mode=mode,
    )
    phase_note = ""
    if v.phase in ("2",) and state == "yellow" and int(ctx.profile.get("phase") or 1) < 2:
        phase_note = " O plano sugere este exercício mais para a frente (fase 2)."

    if state == "red":
        return Decision(
            state="red", reason_code=code if code != "CATALOG" else "CATALOG_RED", label="Agora não",
            detail=detail or "Fora desta fase.", **common,
        )

    if state == "yellow":
        label = "Fazer com precaução"
        can_start = not blocking_yellow
        reason_code = code if code != "CATALOG" else "CATALOG_YELLOW"
        if not plan_level:
            if mode in ("leve", "nao_avaliado"):
                can_start = False
                reason_code = "DAY_MODE_GREEN_ONLY"
                label = "Hoje só os verdes"
                detail = f"{DAY_MODES[mode][1]} {detail}".strip()
            elif mode == "leve_pernas" and (v.group_key in LEG_GROUPS):
                can_start = False
                reason_code = "DAY_MODE_LEGS"
                label = "Hoje sem amarelo de perna"
                detail = f"{DAY_MODES[mode][1]} {detail}".strip()
        return Decision(
            state="yellow", reason_code=reason_code, label=label, detail=(detail + phase_note).strip(),
            can_start=can_start, requires_ack=can_start, **common,
        )

    return Decision(
        state="green", reason_code="CATALOG_GREEN", label="Liberado", detail=v.reason or "", can_start=True, **common,
    )
