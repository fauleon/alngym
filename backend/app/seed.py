"""Carga inicial idempotente: catálogo, alimentos e a conta do dono.

A conta do dono recebe o plano do guia de referência (doc 03). Regras da
importação (doc 02/08, cenário A19): itens 'verde se liberado' entram como
condição PENDENTE (amarelo) até haver confirmação individual; só a bicicleta,
autorizada explicitamente no guia, entra liberada. Esteira e corrida entram
como restrições.
"""
from __future__ import annotations

import unicodedata
from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .catalog import CATALOG_VERSION, VARIANTS
from .clock import local_today, monday_of
from .config import settings
from .foods import FOODS
from .models import (
    CareLink,
    Clearance,
    ExerciseVariant,
    Food,
    FunctionActivity,
    NutritionTarget,
    PlanDay,
    PlanItem,
    PlanVersion,
    Restriction,
    User,
)
from .plans import ensure_plan
from .semaforo import sync_semaforo
from .security import SPECIALTY_SCOPES, hash_password

VARIANT_FIELDS = {
    "name": "name", "alias": "alias", "group_label": "group_label", "muscles": "muscles", "equipment": "equipment",
    "category": "category", "dose_kind": "dose_kind", "side_label": "side_label", "regions": "regions",
    "activities": "activities", "setup": "setup", "execution": "execution", "breathing": "breathing", "cues": "cues",
    "markers": "markers", "safety": "safety", "alternatives": "alternatives", "figure": "figure",
}


def fold(text: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c)).lower().strip()


def sync_catalog(db: Session) -> None:
    existing = {v.id: v for v in db.scalars(select(ExerciseVariant).where(ExerciseVariant.owner_id.is_(None))).all()}
    for data in VARIANTS:
        fields = {attr: data.get(key) for key, attr in VARIANT_FIELDS.items()}
        current = existing.get(data["id"])
        if current is None:
            db.add(ExerciseVariant(id=data["id"], content_version=CATALOG_VERSION, **fields))
        elif current.content_version < CATALOG_VERSION:
            for attr, value in fields.items():
                setattr(current, attr, value)
            current.content_version = CATALOG_VERSION
    db.flush()


def sync_foods(db: Session) -> None:
    names = set(db.scalars(select(Food.name).where(Food.owner_id.is_(None))).all())
    for name, group, kcal, p, c, f, fiber, portion, grams in FOODS:
        if name in names:
            continue
        db.add(
            Food(
                name=name, search_name=fold(name), group_label=group, kcal=kcal, protein=p, carbs=c, fat=f,
                fiber=fiber, portion_name=portion, portion_g=grams, source="referencia",
            )
        )
    db.flush()


# (variante, campos de dose)
BIKE_DAY = ("bike-estacionaria", dict(duration_min_s=1200, duration_max_s=1800))
BIKE_WARMUP = (
    "bike-estacionaria",
    dict(duration_min_s=1200, duration_max_s=1800, warmup_s=300, notes="5 min de aquecimento contam nos 20–30 min do dia."),
)
STRENGTH_REST = dict(rest_s_min=90, rest_s_max=120)

OWNER_WEEK: dict[int, tuple[str, str | None, list[tuple[str, dict]]]] = {
    0: ("Bicicleta", "20–30 min em ritmo confortável.", [BIKE_DAY]),
    1: (
        "Peito e tríceps",
        "Comece com 5 min de bicicleta e complete os minutos do dia no final.",
        [
            BIKE_WARMUP,
            ("supino-sentado-encosto", dict(sets_min=2, sets_max=2, reps_min=10, reps_max=12, load_note="leve, conforme orientação", **STRENGTH_REST)),
            ("triceps-maquina-apoio", dict(sets_min=1, sets_max=2, reps_min=10, reps_max=10, load_note="leve, conforme orientação", **STRENGTH_REST)),
            ("panturrilha-sentada-livre", dict(sets_min=2, sets_max=2, reps_min=10, reps_max=12, load_note="sem carga extra", rest_s_min=60, rest_s_max=90)),
            ("quadriceps-isometrico", dict(sets_min=1, sets_max=1, reps_min=5, reps_max=5, per_side=True, hold_s=3, rest_s_min=30, rest_s_max=60)),
            ("elevacao-diagonal-sentada", dict(sets_min=1, sets_max=1, reps_min=6, reps_max=6, load_note="sem halteres", optional=True, rest_s_min=60, rest_s_max=90)),
        ],
    ),
    2: ("Bicicleta", "Responda como você acordou depois do treino de terça.", [BIKE_DAY]),
    3: ("Bicicleta", "Amanhã: costas e bíceps.", [BIKE_DAY]),
    4: (
        "Costas e bíceps",
        "Comece com 5 min de bicicleta e complete os minutos do dia no final.",
        [
            BIKE_WARMUP,
            ("remada-apoio-peito", dict(sets_min=2, sets_max=2, reps_min=10, reps_max=12, load_note="leve, conforme orientação", **STRENGTH_REST)),
            ("rosca-sentada-encosto", dict(sets_min=1, sets_max=2, reps_min=10, reps_max=10, per_side=True, load_note="leve, conforme orientação", **STRENGTH_REST)),
            ("flexora-sentada", dict(sets_min=1, sets_max=2, reps_min=10, reps_max=10, load_note="leve, conforme orientação", **STRENGTH_REST)),
            ("gluteo-isometrico-apoiado", dict(sets_min=1, sets_max=1, reps_min=6, reps_max=6, hold_s=3, rest_s_min=30, rest_s_max=60)),
            ("ativacao-abdominal", dict(sets_min=1, sets_max=1, reps_min=5, reps_max=5, optional=True, rest_s_min=30, rest_s_max=60)),
        ],
    ),
    5: ("Bicicleta", "Retorno sobre o treino de sexta.", [BIKE_DAY]),
    6: ("Bicicleta", "Resumo do realizado e próxima semana.", [BIKE_DAY]),
}

PENDING_CONDITIONS = {
    "supino-sentado-encosto": "Verde se liberado: versão sentada, com encosto e carga leve",
    "triceps-maquina-apoio": "Verde se liberado: confirmar a variante disponível nesta academia",
    "panturrilha-sentada-livre": "Verde se liberado: sem carga extra",
    "quadriceps-isometrico": "Confirmar a posição do joelho; dose proposta, ainda inativa",
    "elevacao-diagonal-sentada": "Opcional: amplitude individual para a cervical a definir",
    "remada-apoio-peito": "Verde se liberado: com apoio no peito",
    "rosca-sentada-encosto": "Verde se liberado: sentada com encosto",
    "flexora-sentada": "Depende do ajuste e da amplitude do joelho",
    "gluteo-isometrico-apoiado": "Verde se liberado: contrair sem elevar o quadril",
    "ativacao-abdominal": "Opcional: somente após demonstração",
}


def build_week_plan(db: Session, patient: User, week: dict, effective_from: date, source: str, author_name: str) -> PlanVersion:
    plan = ensure_plan(db, patient)
    v = PlanVersion(
        plan_id=plan.id, number=1, status="published", effective_from=effective_from, author_id=patient.id,
        author_name=author_name, source=source, note="Plano importado do guia de referência.",
    )
    from .clock import utcnow

    v.published_at = utcnow()
    db.add(v)
    db.flush()
    for wd, (focus, note, items) in week.items():
        db.add(PlanDay(version_id=v.id, weekday=wd, focus=focus, note=note))
        for pos, (variant_id, dose) in enumerate(items):
            db.add(PlanItem(version_id=v.id, weekday=wd, position=pos, variant_id=variant_id, **dose))
    db.flush()
    return v


def seed_owner(db: Session) -> User | None:
    if db.scalar(select(func.count(User.id))) > 0:
        return None
    owner = User(
        username=settings.owner_username.lower(),
        display_name=settings.owner_name,
        role="athlete",
        is_admin=True,
        password_hash=hash_password(settings.owner_password),
        must_change_password=True,
        timezone=settings.owner_timezone,
        regions=["lombar", "cervical", "joelho"],
        prefs={"rest_sound": True, "haptics": True, "load_step": 2.5, "theme": "auto"},
        wellhub={"enabled": False},
    )
    db.add(owner)
    db.flush()
    today = local_today(owner.timezone)
    build_week_plan(db, owner, OWNER_WEEK, monday_of(today), "import_guide", "Guia de referência")

    db.add(
        Clearance(
            patient_id=owner.id, variant_id="bike-estacionaria", status="active",
            conditions="20–30 min por dia, em ritmo confortável", max_duration_s=1800,
            valid_from=today, source="import_guide", author_name="Guia de referência", recorded_by_id=owner.id,
        )
    )
    for variant_id, condition in PENDING_CONDITIONS.items():
        db.add(
            Clearance(
                patient_id=owner.id, variant_id=variant_id, status="pending", conditions=condition,
                valid_from=today, source="import_guide", author_name="Guia de referência", recorded_by_id=owner.id,
            )
        )
    db.add(
        Restriction(
            patient_id=owner.id, target_type="activity", target="esteira", label="Esteira suspensa",
            reason="Fora do treino atual, inclusive para caminhada. A bicicleta é a opção prevista neste plano.",
            region="lombar", source="import_guide", author_name="Guia de referência", recorded_by_id=owner.id,
            valid_from=today,
        )
    )
    db.add(
        Restriction(
            patient_id=owner.id, target_type="activity", target="corrida", label="Corrida suspensa",
            reason="Corrida está fora do treino atual. A bicicleta é a opção prevista neste plano.",
            region="lombar", source="import_guide", author_name="Guia de referência", recorded_by_id=owner.id,
            valid_from=today,
        )
    )
    db.add(FunctionActivity(patient_id=owner.id, name="Levantar da cadeira"))
    db.add(NutritionTarget(patient_id=owner.id, water_ml=2500, source="default", note="Meta padrão de água; ajuste com sua nutricionista."))
    db.flush()
    return owner


def run_seed(db: Session) -> None:
    sync_catalog(db)
    sync_semaforo(db)
    sync_foods(db)
    seed_owner(db)
    if settings.seed_demo:
        seed_demo(db)
    db.commit()


# ---------------------------------------------------------------- massa de teste (doc 08)


DEMO_PASSWORD = "Demo-senha-2026"


def _demo_user(db: Session, username: str, name: str, role: str = "athlete", specialty: str | None = None) -> User:
    u = db.scalar(select(User).where(User.username == username))
    if u:
        return u
    u = User(
        username=username, display_name=name, role=role, specialty=specialty,
        password_hash=hash_password(DEMO_PASSWORD), must_change_password=False, onboarded=True,
        timezone="America/Sao_Paulo", regions=["lombar", "joelho"] if role == "athlete" else [],
    )
    db.add(u)
    db.flush()
    return u


def seed_demo(db: Session) -> dict[str, User]:
    """Contas fictícias: aluno1 (só bike), aluno2 (bike + supino), aluno3 (restrição de joelho),
    fisio vinculada ao aluno2, nutri vinculada ao aluno1, admin sem vínculo clínico."""
    users = {
        "aluno1": _demo_user(db, "demo.aluno1", "Aluno Demo 1"),
        "aluno2": _demo_user(db, "demo.aluno2", "Aluno Demo 2"),
        "aluno3": _demo_user(db, "demo.aluno3", "Aluno Demo 3"),
        "fisio": _demo_user(db, "demo.fisio", "Fisio Demo", "professional", "fisioterapeuta"),
        "nutri": _demo_user(db, "demo.nutri", "Nutri Demo", "professional", "nutricionista"),
        "admin": _demo_user(db, "demo.admin", "Admin Demo"),
    }
    users["admin"].is_admin = True
    from .plans import get_plan

    for key in ("aluno1", "aluno2", "aluno3"):
        u = users[key]
        if get_plan(db, u.id) is None:
            today = local_today(u.timezone)
            build_week_plan(db, u, OWNER_WEEK, monday_of(today) - timedelta(days=7), "self", u.display_name)
            db.add(
                Clearance(
                    patient_id=u.id, variant_id="bike-estacionaria", status="active", conditions="20–30 min/dia",
                    max_duration_s=1800, valid_from=today - timedelta(days=7), source="self_report", recorded_by_id=u.id,
                )
            )
    today = local_today("America/Sao_Paulo")
    if not db.scalar(select(Clearance.id).where(Clearance.patient_id == users["aluno2"].id, Clearance.variant_id == "supino-sentado-encosto")):
        db.add(
            Clearance(
                patient_id=users["aluno2"].id, variant_id="supino-sentado-encosto", status="active",
                conditions="Com encosto e carga leve", max_sets=2, max_reps=12, valid_from=today - timedelta(days=7),
                source="professional_review", author_name="Fisio Demo", author_specialty="fisioterapeuta",
                author_id=users["fisio"].id, recorded_by_id=users["fisio"].id,
            )
        )
    if not db.scalar(select(Restriction.id).where(Restriction.patient_id == users["aluno3"].id)):
        db.add(
            Restriction(
                patient_id=users["aluno3"].id, target_type="activity", target="flexora", label="Flexora suspensa",
                reason="Restrição atual do joelho para flexão com carga.", region="joelho", source="self_report",
                recorded_by_id=users["aluno3"].id, valid_from=today - timedelta(days=1),
            )
        )
        db.add(
            Clearance(
                patient_id=users["aluno3"].id, variant_id="flexora-sentada", status="active",
                conditions="Liberação antiga", valid_from=today - timedelta(days=60), source="self_report",
                recorded_by_id=users["aluno3"].id,
            )
        )
    for patient, pro in (("aluno2", "fisio"), ("aluno1", "nutri")):
        if not db.scalar(select(CareLink.id).where(CareLink.patient_id == users[patient].id, CareLink.professional_user_id == users[pro].id)):
            db.add(
                CareLink(
                    patient_id=users[patient].id, professional_user_id=users[pro].id,
                    scopes=SPECIALTY_SCOPES[users[pro].specialty or "outro"],
                )
            )
    db.flush()
    return users
