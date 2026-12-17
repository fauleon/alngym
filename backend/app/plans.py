"""Plano versionado: versão publicada é imutável; edição cria rascunho por autor
que vira nova versão ao publicar. Sessões guardam a versão usada."""
from __future__ import annotations

from datetime import date
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .clock import utcnow
from .models import ExerciseVariant, Plan, PlanDay, PlanItem, PlanVersion, User

DOSE_FIELDS = [
    "sets_min", "sets_max", "reps_min", "reps_max", "per_side", "hold_s", "duration_min_s", "duration_max_s",
    "rest_s_min", "rest_s_max", "load_kg", "load_note", "warmup_s", "optional", "notes",
    "block", "essential", "effort_max", "hold_s_max", "limit_ack",
]


def get_plan(db: Session, patient_id: str) -> Plan | None:
    return db.scalar(select(Plan).where(Plan.patient_id == patient_id).order_by(Plan.created_at.asc()))


def ensure_plan(db: Session, patient: User) -> Plan:
    plan = get_plan(db, patient.id)
    if plan is None:
        plan = Plan(patient_id=patient.id, name="Plano de treino")
        db.add(plan)
        db.flush()
    return plan


def latest_published(db: Session, plan_id: str) -> PlanVersion | None:
    return db.scalar(
        select(PlanVersion)
        .where(PlanVersion.plan_id == plan_id, PlanVersion.status == "published")
        .order_by(PlanVersion.number.desc())
    )


def effective_version(db: Session, plan_id: str, on: date) -> PlanVersion | None:
    return db.scalar(
        select(PlanVersion)
        .where(
            PlanVersion.plan_id == plan_id,
            PlanVersion.status == "published",
            PlanVersion.effective_from <= on,
        )
        .order_by(PlanVersion.effective_from.desc(), PlanVersion.number.desc())
    )


def draft_for(db: Session, plan_id: str, author_id: str) -> PlanVersion | None:
    return db.scalar(
        select(PlanVersion).where(
            PlanVersion.plan_id == plan_id, PlanVersion.status == "draft", PlanVersion.author_id == author_id
        )
    )


def next_number(db: Session, plan_id: str) -> int:
    current = db.scalar(
        select(func.max(PlanVersion.number)).where(PlanVersion.plan_id == plan_id, PlanVersion.status == "published")
    )
    return (current or 0) + 1


def version_items(db: Session, version_id: str) -> list[PlanItem]:
    return list(
        db.scalars(
            select(PlanItem).where(PlanItem.version_id == version_id).order_by(PlanItem.weekday, PlanItem.position)
        ).all()
    )


def version_days(db: Session, version_id: str) -> dict[int, PlanDay]:
    return {d.weekday: d for d in db.scalars(select(PlanDay).where(PlanDay.version_id == version_id)).all()}


def copy_version(
    db: Session,
    src: PlanVersion | None,
    plan: Plan,
    *,
    number: int,
    status: str,
    author: User,
    author_name: str,
    source: str,
    note: str | None = None,
    effective_from: date | None = None,
    base_number: int | None = None,
) -> PlanVersion:
    v = PlanVersion(
        plan_id=plan.id,
        number=number,
        status=status,
        base_number=base_number,
        effective_from=effective_from,
        author_id=author.id,
        author_name=author_name,
        source=source,
        note=note,
        published_at=utcnow() if status == "published" else None,
        program=src.program if src is not None else None,
        origin_template=src.origin_template if src is not None else None,
    )
    db.add(v)
    db.flush()
    if src is not None:
        for d in version_days(db, src.id).values():
            db.add(PlanDay(version_id=v.id, weekday=d.weekday, focus=d.focus, note=d.note))
        for it in version_items(db, src.id):
            db.add(
                PlanItem(
                    version_id=v.id,
                    item_key=it.item_key,
                    weekday=it.weekday,
                    position=it.position,
                    variant_id=it.variant_id,
                    **{f: getattr(it, f) for f in DOSE_FIELDS},
                )
            )
    else:
        for wd in range(7):
            db.add(PlanDay(version_id=v.id, weekday=wd, focus="Descanso", note=None))
    db.flush()
    return v


# ---------------------------------------------------------------- dose


def _num(x) -> str:
    if isinstance(x, float) and x.is_integer():
        return str(int(x))
    return str(x)


def _range(a, b, unit: str = "") -> str | None:
    if a is None and b is None:
        return None
    a = b if a is None else a
    b = a if b is None else b
    text = _num(a) if a == b else f"{_num(a)}–{_num(b)}"
    return text + unit


def _minutes(seconds: int | None):
    if seconds is None:
        return None
    return seconds // 60 if seconds % 60 == 0 else round(seconds / 60, 1)


def dose_text(item: PlanItem, variant: ExerciseVariant) -> str:
    if item.duration_min_s or item.duration_max_s:
        text = _range(_minutes(item.duration_min_s), _minutes(item.duration_max_s), " min") or ""
        if item.warmup_s:
            text += f" · {_minutes(item.warmup_s)} min de aquecimento"
        return text
    sets = _range(item.sets_min, item.sets_max)
    reps = _range(item.reps_min, item.reps_max)
    side = f" por {variant.side_label or 'lado'}" if item.per_side else ""
    hold = _range(item.hold_s, item.hold_s_max, " s") if item.hold_s else None
    if hold and (not reps or (item.reps_min in (None, 1) and item.reps_max in (None, 1))):
        # Prancha e isometria: "3 × 10–20 s por lado"
        return f"{sets} × {hold}{side}" if sets else f"{hold}{side}"
    if sets and reps:
        text = f"{sets} × {reps}{side}"
    else:
        text = (reps or sets or "") + side
    if hold:
        text += f", segurando {hold}"
    return text


def rest_text(item: PlanItem) -> str | None:
    return _range(item.rest_s_min, item.rest_s_max, " s")


def to_float(value: Decimal | float | None) -> float | None:
    return float(value) if value is not None else None


def dose_dict(item: PlanItem, variant: ExerciseVariant) -> dict:
    return {
        "kind": variant.dose_kind,
        "sets_min": item.sets_min,
        "sets_max": item.sets_max,
        "reps_min": item.reps_min,
        "reps_max": item.reps_max,
        "per_side": item.per_side,
        "side_label": variant.side_label or "lado",
        "hold_s": item.hold_s,
        "duration_min_s": item.duration_min_s,
        "duration_max_s": item.duration_max_s,
        "rest_s_min": item.rest_s_min,
        "rest_s_max": item.rest_s_max,
        "load_kg": to_float(item.load_kg),
        "load_note": item.load_note,
        "warmup_s": item.warmup_s,
        "hold_s_max": item.hold_s_max,
        "block": item.block,
        "essential": bool(item.essential),
        "effort_max": item.effort_max,
        "limit_ack": bool(item.limit_ack),
        "text": dose_text(item, variant),
        "rest_text": rest_text(item),
    }


def item_signature(item: PlanItem) -> tuple:
    return tuple([item.variant_id, item.weekday, item.position] + [getattr(item, f) for f in DOSE_FIELDS])


def diff_versions(db: Session, old: PlanVersion | None, new: PlanVersion, variants: dict[str, ExerciseVariant]) -> list[dict]:
    """Resumo legível das diferenças entre duas versões (para revisar antes de publicar)."""
    from .clock import WEEKDAYS

    old_items = {i.item_key: i for i in version_items(db, old.id)} if old else {}
    new_items = {i.item_key: i for i in version_items(db, new.id)}
    old_days = version_days(db, old.id) if old else {}
    new_days = version_days(db, new.id)
    changes: list[dict] = []
    for wd in range(7):
        a = old_days.get(wd)
        b = new_days.get(wd)
        if (a.focus if a else None) != (b.focus if b else None):
            changes.append({"type": "focus", "weekday": wd, "text": f"{WEEKDAYS[wd].capitalize()}: foco “{b.focus if b else ''}”"})
    for key, it in new_items.items():
        v = variants.get(it.variant_id)
        name = v.name if v else it.variant_id
        if key not in old_items:
            changes.append({"type": "added", "weekday": it.weekday, "text": f"{WEEKDAYS[it.weekday].capitalize()}: + {name} ({dose_text(it, v) if v else ''})"})
            continue
        prev = old_items[key]
        if prev.weekday != it.weekday:
            changes.append({"type": "moved", "weekday": it.weekday, "text": f"{name}: {WEEKDAYS[prev.weekday]} → {WEEKDAYS[it.weekday]}"})
        if v and dose_text(prev, v) != dose_text(it, v):
            changes.append({"type": "dose", "weekday": it.weekday, "text": f"{name}: {dose_text(prev, v)} → {dose_text(it, v)}"})
        elif any(getattr(prev, f) != getattr(it, f) for f in DOSE_FIELDS):
            changes.append({"type": "detail", "weekday": it.weekday, "text": f"{name}: descanso, carga ou observações alterados"})
        elif prev.position != it.position:
            changes.append({"type": "order", "weekday": it.weekday, "text": f"{name}: nova ordem no dia"})
    for key, it in old_items.items():
        if key not in new_items:
            v = variants.get(it.variant_id)
            changes.append({"type": "removed", "weekday": it.weekday, "text": f"{WEEKDAYS[it.weekday].capitalize()}: − {v.name if v else it.variant_id}"})
    return changes
