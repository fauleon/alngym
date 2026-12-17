"""Catálogo com semáforo, fontes e treinos prontos (arquivos 01, 02 e 03 de 16/12/2026).

Importação repetível: chave em `id` + `versao_catalogo`. Nunca apaga. Exercício que
sai do catálogo fica com active=False, porque o histórico aponta para ele.
As variantes antigas (sem cor de catálogo) continuam valendo para o histórico, mas
saem da lista de escolha.
"""
from __future__ import annotations

import json
from datetime import date
from functools import lru_cache
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Evidence, ExerciseVariant, WorkoutTemplate

DATA = Path(__file__).with_name("data")

COLOR_STATE = {"verde": "green", "amarelo": "yellow", "vermelho": "red"}
STATE_COLOR = {v: k for k, v in COLOR_STATE.items()}
RANK = {"green": 0, "yellow": 1, "red": 2}

GROUP_LABELS = {
    "peito": "Peito", "costas": "Costas", "ombros": "Ombros", "biceps": "Bíceps", "triceps": "Tríceps",
    "quadril": "Quadril e glúteo", "quadriceps": "Frente da coxa", "posterior": "Parte de trás da coxa",
    "panturrilha": "Panturrilha", "coluna": "Coluna e abdômen", "mobilidade": "Mobilidade", "cardio": "Cardio",
}
# Grupos de perna: modo "leve para pernas" tira os amarelos destes grupos.
LEG_GROUPS = {"quadriceps", "posterior", "panturrilha", "quadril"}
LEG_DAY_GROUPS = {"quadriceps", "posterior"}
CARDIO_BLOCKED = {"esteira", "corrida_saltos", "eliptico", "remo_ergometro"}
BIKE_ID = "bike"

# Registro por tempo parado (segundos), com ou sem repetições.
HOLD_IDS = {
    "bird_dog", "bird_dog_em_pe", "curl_up_mcgill", "prancha_lateral_joelhos", "prancha_lateral_parede",
    "prancha_lateral_completa", "prancha_frontal", "extensora_isometrica_60", "isometria_parede", "along_flexor_quadril",
}
PER_SIDE_IDS = {
    "bird_dog", "bird_dog_em_pe", "curl_up_mcgill", "prancha_lateral_joelhos", "prancha_lateral_parede",
    "prancha_lateral_completa", "pallof_press", "rotacao_externa", "abducao_deitado", "along_flexor_quadril",
    "remada_unilateral_cabo",
}

# Figura e técnica reaproveitadas das variantes antigas quando o movimento é o mesmo.
# (id novo -> (figura, variante antiga cuja técnica vale igual ou None))
LEGACY = {
    "supino_maquina": ("supino-sentado-encosto", "supino-sentado-encosto"),
    "supino_inclinado_maquina": ("supino-sentado-encosto", None),
    "crucifixo_maquina": ("crucifixo-maquina", "crucifixo-maquina"),
    "supino_barra": ("supino-reto-barra", "supino-reto-barra"),
    "puxada_frontal": ("puxada-alta", "puxada-alta"),
    "remada_peito_apoiado": ("remada-apoio-peito", "remada-apoio-peito"),
    "remada_baixa": ("remada-sentada-polia", "remada-sentada-polia"),
    "remada_curvada": ("remada-curvada-barra", None),
    "levantamento_terra": ("levantamento-terra", None),
    "desenvolvimento_maquina": ("desenvolvimento-maquina", "desenvolvimento-maquina"),
    "elevacao_lateral_sentado": ("elevacao-lateral", None),
    "elevacao_lateral_em_pe": ("elevacao-lateral", None),
    "triceps_maquina": ("triceps-maquina-apoio", "triceps-maquina-apoio"),
    "triceps_corda": ("triceps-polia", "triceps-polia"),
    "rosca_martelo_sentado": ("rosca-sentada-encosto", None),
    "rosca_scott_maquina": ("rosca-scott-maquina", "rosca-scott-maquina"),
    "panturrilha_sentado": ("panturrilha-sentada-livre", None),
    "panturrilha_em_pe_maquina": ("panturrilha-em-pe", None),
    "extensora_isometrica_60": ("cadeira-extensora", None),
    "extensora_90_45": ("cadeira-extensora", None),
    "extensora_completa": ("cadeira-extensora", None),
    "cadeira_flexora": ("flexora-sentada", "flexora-sentada"),
    "mesa_flexora": ("flexora-deitada", "flexora-deitada"),
    "cadeira_abdutora": ("cadeira-abdutora", "cadeira-abdutora"),
    "cadeira_adutora": ("cadeira-adutora", "cadeira-adutora"),
    "agachamento_barra": ("agachamento-livre", None),
    "afundo_passada": ("afundo", None),
    "ponte_gluteo": ("elevacao-pelvica", None),
    "hip_thrust_maquina": ("elevacao-pelvica", None),
    "bird_dog": ("perdigueiro", None),
    "dead_bug": ("dead-bug", None),
    "prancha_frontal": ("prancha-frontal", None),
    "giro_tronco": ("rotacao-tronco-polia", None),
    "abdominal_completo": ("abdominal-maquina", None),
    "bike": ("bike-estacionaria", None),
    "esteira": ("esteira-caminhada", None),
    "corrida_saltos": ("esteira-corrida", None),
    "eliptico": ("eliptico", None),
}

ACTIVITIES = {
    "esteira": ["esteira", "caminhada"],
    "corrida_saltos": ["corrida", "impacto"],
    "leg_press_curto": ["leg-press"], "leg_press_profundo": ["leg-press"],
    "cadeira_flexora": ["flexora"], "mesa_flexora": ["flexora"],
    "extensora_isometrica_60": ["extensora"], "extensora_90_45": ["extensora"], "extensora_completa": ["extensora"],
    "supino_maquina": ["supino"], "supino_inclinado_maquina": ["supino"], "supino_barra": ["supino"], "supino_halteres": ["supino"],
    "agachamento_barra": ["carga-axial"], "agachamento_hack": ["carga-axial"], "bom_dia": ["carga-axial", "flexao-lombar-com-carga"],
    "levantamento_terra": ["flexao-lombar-com-carga", "peso-livre-pesado"], "remada_curvada": ["flexao-lombar-com-carga"],
    "stiff": ["flexao-lombar-com-carga"], "giro_tronco": ["rotacao-com-carga"],
    "desenvolvimento_em_pe": ["acima-da-cabeca"], "desenvolvimento_maquina": ["acima-da-cabeca"],
}

REGIONS = {
    "quadriceps": ["joelho"], "posterior": ["joelho"], "panturrilha": [], "quadril": ["quadril"],
    "coluna": ["lombar"], "costas": ["lombar"], "ombros": ["ombro"], "cardio": ["joelho"],
}


@lru_cache(maxsize=1)
def catalog_data() -> dict:
    return json.loads((DATA / "catalogo.json").read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def evidence_data() -> list[dict]:
    return json.loads((DATA / "evidencias.json").read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def templates_data() -> dict:
    return json.loads((DATA / "treinos_prontos.json").read_text(encoding="utf-8"))


def category_for(e: dict) -> str:
    if e["grupo"] == "cardio":
        return "cardio"
    if e["grupo"] in ("coluna", "mobilidade"):
        return "control"
    if e["id"] in HOLD_IDS:
        return "isometric"
    return "strength"


def dose_kind_for(e: dict) -> str:
    if e["grupo"] == "cardio":
        return "duration"
    return "hold" if e["id"] in HOLD_IDS else "reps"


def sync_semaforo(db: Session) -> None:
    data = catalog_data()
    tag = data["versao_catalogo"]
    rows = {v.id: v for v in db.scalars(select(ExerciseVariant).where(ExerciseVariant.owner_id.is_(None))).all()}
    new_ids = set()
    for e in data["exercicios"]:
        new_ids.add(e["id"])
        figure, legacy_id = LEGACY.get(e["id"], ("generic", None))
        legacy = rows.get(legacy_id) if legacy_id else None
        fields = dict(
            name=e["nome"], group_label=GROUP_LABELS.get(e["grupo"], e["grupo"]), equipment=e["equipamento"],
            category=category_for(e), dose_kind=dose_kind_for(e), side_label="lado" if e["id"] in PER_SIDE_IDS else None,
            regions=REGIONS.get(e["grupo"], []), activities=ACTIVITIES.get(e["id"], []),
            figure=figure, base_color=e["cor"], reason=e["motivo"], limit_text=e["limite"], group_key=e["grupo"],
            location=e["local"], phase=str(e["fase"]), knee_min=(e.get("joelho") or [None, None])[0],
            knee_max=(e.get("joelho") or [None, None])[1], sources=list(e["fontes"]), swaps=list(e["troca"]),
            catalog_tag=tag, active=True, safety=e["limite"],
            setup=list(legacy.setup or []) if legacy else [],
            execution=list(legacy.execution or []) if legacy else [],
            cues=[e["limite"]], markers=list(legacy.markers or []) if legacy else [],
            breathing="Solte o ar na hora da força. Não prenda a respiração.",
            muscles=list(legacy.muscles or []) if legacy else [],
        )
        current = rows.get(e["id"])
        if current is None:
            db.add(ExerciseVariant(id=e["id"], content_version=1, **fields))
        elif current.catalog_tag != tag:
            for k, v in fields.items():
                setattr(current, k, v)
            current.content_version = (current.content_version or 1) + 1
    for vid, v in rows.items():
        if vid in new_ids:
            continue
        if v.base_color is not None:
            v.active = False  # saiu do catálogo novo
        elif v.active:
            v.active = False  # variante antiga: fica para o histórico, fora da lista de escolha
    db.flush()

    ev_rows = {e.id: e for e in db.scalars(select(Evidence)).all()}
    for e in evidence_data():
        fields = dict(
            title=e["titulo"], ref=e.get("ref"), year=e.get("ano"), kind=e.get("tipo"), weight=e.get("peso"),
            url=e.get("url"), app_text=e["texto_app"], status=e.get("situacao", "ativa"),
            reviewed_on=date.fromisoformat(e["revisado_em"]) if e.get("revisado_em") else None,
        )
        row = ev_rows.get(e["id"])
        if row is None:
            db.add(Evidence(id=e["id"], **fields))
        else:
            for k, v in fields.items():
                setattr(row, k, v)
    db.flush()

    td = templates_data()
    version = td["versao_catalogo"]
    existing = {(t.slug, t.version) for t in db.scalars(select(WorkoutTemplate)).all()}
    for m in td["modelos"]:
        if (m["slug"], version) in existing:
            continue  # modelo publicado não muda
        db.add(
            WorkoutTemplate(
                slug=m["slug"], version=version, name=m["nome"], status=td.get("situacao", "aguardando_confirmacao"),
                profile_target=list(td.get("perfil_alvo", [])), location=m.get("local", "academia"),
                data={**m, "bike": td.get("bike"), "semanas": td.get("semanas")},
            )
        )
    db.flush()


def evidence_map(db: Session) -> dict[str, Evidence]:
    return {e.id: e for e in db.scalars(select(Evidence)).all()}


def evidence_brief(e: Evidence) -> dict:
    return {
        "id": e.id, "title": e.title, "ref": e.ref, "year": e.year, "kind": e.kind, "weight": e.weight,
        "url": e.url, "text": e.app_text, "status": e.status,
    }


def latest_template(db: Session, slug: str) -> WorkoutTemplate | None:
    return db.scalar(select(WorkoutTemplate).where(WorkoutTemplate.slug == slug).order_by(WorkoutTemplate.created_at.desc()))


def expand_template(db: Session, t: WorkoutTemplate) -> list[dict]:
    """Dias do modelo (o de 5 dias é derivado do de 6). Retorna [{dia_semana, titulo, itens}]."""
    data = t.data or {}
    if data.get("baseado_em"):
        base = latest_template(db, data["baseado_em"])
        days = [d for d in expand_template(db, base) if d["dia_semana"] in data.get("usar_dias", [])] if base else []
        out = []
        for d in days:
            key = str(d["dia_semana"])
            remove = set(data.get("remover", {}).get(key, []))
            items = [i for i in d["itens"] if i["exercicio_id"] not in remove]
            items = list(data.get("acrescentar_no_inicio", {}).get(key, [])) + items
            out.append({**d, "itens": items})
        return out
    if data.get("itens") is not None:
        return [{"dia_semana": None, "titulo": t.name, "itens": data["itens"]}]
    return list(data.get("dias", []))
