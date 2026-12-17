"""Regras da ficha (arquivo 04, seções 3, 4, 5 e 6).

INV-01 vermelho nunca entra em ficha publicada · INV-04 todo dia de treino tem força e
bicicleta · INV-05 bicicleta dentro do limite liberado · INV-06 cardio de impacto bloqueado ·
INV-07 teto de esforço não sobe pelo aluno · INV-08 publicar cria versão nova.

As regras de dia (INV-04/05) valem para fichas montadas com o catálogo novo; fichas antigas
continuam como estavam até serem refeitas.
"""
from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from .clock import WEEKDAYS, monday_of
from .decision import PatientContext, decide
from .models import Clearance, DayOverride, ExerciseVariant, PatientLimit, PlanItem, PlanVersion
from .plans import version_days, version_items
from .semaforo import BIKE_ID, CARDIO_BLOCKED, LEG_DAY_GROUPS

BIKE_IDS = {BIKE_ID, "bike-estacionaria", "bike-reclinada"}
CONFIRM_CODES = {"AMARELO_PRECISA_CIENCIA", "ANTES_DA_FASE", "SERIES_ACIMA_DO_PLANO"}
EFFORT_CEILING = 7  # teto da semana 4 (arquivo 01, seção 7)


# ---------------------------------------------------------------- limites do aluno


def latest_limit(db: Session, patient_id: str, kind: str, today: date) -> float | None:
    rows = db.scalars(
        select(PatientLimit).where(PatientLimit.patient_id == patient_id, PatientLimit.kind == kind).order_by(PatientLimit.created_at.desc())
    ).all()
    for r in rows:
        if r.valid_until is None or r.valid_until >= today:
            return r.value
    return None


def bike_limits(db: Session, ctx: PatientContext) -> tuple[int, int] | None:
    """Minutos (mínimo, máximo) liberados por dia. Vem do perfil do aluno, nunca fixo no código."""
    pid = ctx.patient.id
    hi = latest_limit(db, pid, "bike_max", ctx.today)
    lo = latest_limit(db, pid, "bike_min", ctx.today)
    if hi is None:
        for c in db.scalars(
            select(Clearance).where(Clearance.patient_id == pid, Clearance.variant_id.in_(BIKE_IDS), Clearance.status == "active").order_by(Clearance.created_at.desc())
        ).all():
            if c.max_duration_s and (c.valid_until is None or c.valid_until >= ctx.today):
                hi = c.max_duration_s / 60
                break
    if hi is None:
        return None
    return int(lo if lo is not None else min(20, hi)), int(hi)


# ---------------------------------------------------------------- programa de semanas


def program_week(program: dict | None, on: date) -> dict | None:
    """Semana do programa (1..N) e seus tetos, ou None fora do programa."""
    if not program or not program.get("start"):
        return None
    start = date.fromisoformat(program["start"])
    weeks = program.get("semanas") or []
    idx = (monday_of(on) - start).days // 7
    if idx < 0 or idx >= len(weeks):
        return None
    w = weeks[idx]
    return {
        "week": idx + 1,
        "of": len(weeks),
        "start": (start + timedelta(days=7 * idx)).isoformat(),
        "sets_max": w.get("series_max"),
        "effort_max": w.get("esforco_max"),
        "bike_min": w.get("bike_min"),
    }


# ---------------------------------------------------------------- classificação


def is_catalog(v: ExerciseVariant | None) -> bool:
    return bool(v is not None and v.base_color)


def block_of(item: PlanItem, v: ExerciseVariant) -> str:
    if item.block:
        return item.block
    if v.category == "cardio":
        return "cardio"
    if v.group_key in ("coluna",):
        return "coluna"
    if v.group_key == "mobilidade":
        return "mobilidade"
    return "forca"


def is_strength(item: PlanItem, v: ExerciseVariant) -> bool:
    return block_of(item, v) == "forca"


def catalog_mode(items: list[PlanItem], variants: dict[str, ExerciseVariant]) -> bool:
    return any(is_catalog(variants.get(i.variant_id)) for i in items)


def allowed_swaps(ctx: PatientContext, v: ExerciseVariant, variants: dict[str, ExerciseVariant], skip: set[str] | None = None) -> list[str]:
    out = []
    for sid in v.swaps or []:
        sv = variants.get(sid)
        if sv is None or not sv.active or (skip and sid in skip):
            continue
        d = decide(ctx, sv, plan_level=True)
        if d.state == "red":
            continue
        # Primeiro os já iniciáveis; os pendentes entram depois e continuam pendentes (doc 02 v1.1).
        out.append((0 if d.can_start else 1, sid))
    return [sid for _, sid in sorted(out, key=lambda x: x[0])]


def red_error(ctx: PatientContext, v: ExerciseVariant, variants, weekday: int | None, decision) -> dict:
    code = "CARDIO_BLOQUEADO" if v.id in CARDIO_BLOCKED else "EXERCICIO_VERMELHO"
    return {
        "codigo": code,
        "dia": weekday,
        "exercicio_id": v.id,
        "mensagem": f"{v.name} está vermelho para você agora.",
        "motivo": decision.detail,
        "fontes": decision.sources or list(v.sources or []),
        "substitutos": allowed_swaps(ctx, v, variants),
    }


# ---------------------------------------------------------------- validação


def validate_version(db: Session, ctx: PatientContext, version: PlanVersion, variants: dict[str, ExerciseVariant]) -> dict:
    items = version_items(db, version.id)
    days = version_days(db, version.id)
    erros: list[dict] = []
    avisos: list[dict] = []
    cat = catalog_mode(items, variants)
    limits = bike_limits(db, ctx)
    phase = int(ctx.profile.get("phase") or 1)

    for it in items:
        v = variants.get(it.variant_id)
        if v is None or not is_catalog(v):
            continue
        d = decide(ctx, v, it, plan_level=True)
        if d.state == "red":
            avisos.append(red_error(ctx, v, variants, it.weekday, d))
            continue
        if d.state == "yellow" and not it.limit_ack:
            avisos.append({"codigo": "AMARELO_PRECISA_CIENCIA", "dia": it.weekday, "exercicio_id": v.id, "item_id": it.id, "limite": v.limit_text, "mensagem": f"{v.name}: fazer com precaução. {v.limit_text or ''}".strip()})
        if v.phase == "2" and phase < 2:
            avisos.append({"codigo": "ANTES_DA_FASE", "dia": it.weekday, "exercicio_id": v.id, "item_id": it.id, "mensagem": f"{v.name}: o plano sugere este exercício mais para a frente."})
        if (it.sets_max or 0) >= 4 and is_strength(it, v) and v.id != "extensora_isometrica_60":
            avisos.append({"codigo": "SERIES_ACIMA_DO_PLANO", "dia": it.weekday, "exercicio_id": v.id, "item_id": it.id, "mensagem": f"{v.name}: {it.sets_max} séries. Fica marcado para o profissional ver."})
        if it.effort_max is not None and it.effort_max > EFFORT_CEILING:
            erros.append({"codigo": "LIMITE_ACIMA_DO_PERMITIDO", "dia": it.weekday, "exercicio_id": v.id, "mensagem": f"{v.name}: esforço até {EFFORT_CEILING} de 10 nesta fase."})
        if v.id in {"bike"} | BIKE_IDS and limits is not None:
            lo, hi = limits
            if (it.duration_max_s or 0) > hi * 60 or (it.duration_min_s or 0) and (it.duration_min_s or 0) < lo * 60:
                erros.append({"codigo": "BIKE_FORA_DO_LIMITE", "dia": it.weekday, "exercicio_id": v.id, "mensagem": f"Seu limite liberado é de {lo} a {hi} min por dia.", "limite": {"min": lo, "max": hi}})

    if cat:
        leg_days = []
        for wd in range(7):
            day_items = [i for i in items if i.weekday == wd and i.variant_id in variants]
            if not day_items:
                continue
            name = WEEKDAYS[wd].capitalize()
            strength = [i for i in day_items if is_strength(i, variants[i.variant_id])]
            if strength and not any(block_of(i, variants[i.variant_id]) == "coluna" for i in day_items):
                avisos.append({"codigo": "SEM_BLOCO_DE_COLUNA", "dia": wd, "mensagem": f"{name}: dia sem bloco de coluna."})
            if any(variants[i.variant_id].group_key in LEG_DAY_GROUPS and is_strength(i, variants[i.variant_id]) for i in strength):
                leg_days.append(wd)
        for a, b in zip(leg_days, leg_days[1:]):
            if b - a == 1:
                avisos.append({"codigo": "PERNAS_EM_DIAS_SEGUIDOS", "dia": b, "mensagem": f"{WEEKDAYS[a].capitalize()} e {WEEKDAYS[b]} ficaram com pernas em dias seguidos."})

    need_confirm = any(a["codigo"] in CONFIRM_CODES for a in avisos)
    return {
        "pode_publicar": not erros,
        "erros": erros,
        "avisos": avisos,
        "precisa_confirmar": need_confirm,
        "regras_novas": cat,
        "dias": {wd: (days[wd].focus if wd in days else "Descanso") for wd in range(7)},
    }


# ---------------------------------------------------------------- feriados (arquivo 01, seção 7)

FIXED_HOLIDAYS = {(1, 1), (4, 21), (5, 1), (9, 7), (10, 12), (11, 2), (11, 15), (11, 20), (12, 25)}


def holiday_overrides(db: Session, patient_id: str, version: PlanVersion) -> list[dict]:
    """Feriado em dia de treino vira treino em casa. Se cair na sexta, o treino da sexta passa para o sábado."""
    program = version.program or {}
    if not program.get("start"):
        return []
    start = date.fromisoformat(program["start"])
    n = len(program.get("semanas") or [])
    items = version_items(db, version.id)
    training_days = {i.weekday for i in items}
    created = []
    existing = {o.local_date for o in db.scalars(select(DayOverride).where(DayOverride.patient_id == patient_id, DayOverride.local_date >= start)).all()}
    for k in range(n * 7):
        d = start + timedelta(days=k)
        if (d.month, d.day) not in FIXED_HOLIDAYS or d.weekday() not in training_days or d in existing:
            continue
        db.add(DayOverride(patient_id=patient_id, local_date=d, kind="home", note="Feriado"))
        created.append({"date": d.isoformat(), "kind": "home"})
        sat = d + timedelta(days=1)
        if d.weekday() == 4 and sat.weekday() in training_days and sat not in existing:
            db.add(DayOverride(patient_id=patient_id, local_date=sat, kind="swap_in", source_weekday=4, note="Treino da sexta (feriado)"))
            created.append({"date": sat.isoformat(), "kind": "swap_in"})
    db.flush()
    return created
