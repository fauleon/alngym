from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..clock import local_today
from ..db import get_db
from ..errors import api_error, not_found
from ..models import PlanDay, PlanItem, PlanVersion
from ..plans import (
    DOSE_FIELDS,
    copy_version,
    diff_versions,
    dose_dict,
    draft_for,
    effective_version,
    ensure_plan,
    get_plan,
    latest_published,
    version_days,
    version_items,
)
from ..security import Access, audit, get_access
from ..views import variant_brief, variants_map

router = APIRouter(prefix="/api/p/{pid}/plan", tags=["plan"])


def version_view(db: Session, v: PlanVersion | None, variants: dict) -> dict | None:
    if v is None:
        return None
    items = version_items(db, v.id)
    days = version_days(db, v.id)
    out_days = []
    for wd in range(7):
        d = days.get(wd)
        out_days.append(
            {
                "weekday": wd,
                "focus": d.focus if d else "Descanso",
                "note": d.note if d else None,
                "items": [
                    {
                        "id": i.id,
                        "key": i.item_key,
                        "position": i.position,
                        "optional": i.optional,
                        "notes": i.notes,
                        "variant": variant_brief(variants[i.variant_id]) if i.variant_id in variants else {"id": i.variant_id, "name": i.variant_id},
                        "dose": dose_dict(i, variants[i.variant_id]) if i.variant_id in variants else {},
                    }
                    for i in items
                    if i.weekday == wd
                ],
            }
        )
    return {
        "id": v.id,
        "number": v.number,
        "status": v.status,
        "base_number": v.base_number,
        "effective_from": v.effective_from,
        "author_name": v.author_name,
        "source": v.source,
        "note": v.note,
        "created_at": v.created_at,
        "published_at": v.published_at,
        "days": out_days,
    }


@router.get("")
def plan_overview(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    pid = access.patient.id
    variants = variants_map(db, pid)
    plan = get_plan(db, pid)
    today = local_today(access.patient.timezone)
    if plan is None:
        return {"plan": None, "current": None, "versions": [], "draft": None, "can_edit": access.can()["edit_plan"]}
    versions = db.scalars(
        select(PlanVersion).where(PlanVersion.plan_id == plan.id, PlanVersion.status == "published").order_by(PlanVersion.number.desc())
    ).all()
    current = effective_version(db, plan.id, today)
    latest = latest_published(db, plan.id)
    draft = draft_for(db, plan.id, access.actor.id)
    return {
        "plan": {"id": plan.id, "name": plan.name},
        "current": version_view(db, current, variants),
        "latest_number": latest.number if latest else 0,
        "upcoming": [
            {"number": v.number, "effective_from": v.effective_from, "author_name": v.author_name}
            for v in versions
            if v.effective_from and v.effective_from > today
        ],
        "versions": [
            {
                "number": v.number,
                "effective_from": v.effective_from,
                "author_name": v.author_name,
                "source": v.source,
                "note": v.note,
                "published_at": v.published_at,
                "is_current": current is not None and v.id == current.id,
            }
            for v in versions
        ],
        "draft": version_view(db, draft, variants),
        "can_edit": access.can()["edit_plan"],
    }


@router.get("/versions/{number}")
def get_version(number: int, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    plan = get_plan(db, access.patient.id)
    v = db.scalar(select(PlanVersion).where(PlanVersion.plan_id == plan.id, PlanVersion.number == number, PlanVersion.status == "published")) if plan else None
    if v is None:
        raise not_found("Versão não encontrada.")
    return version_view(db, v, variants_map(db, access.patient.id))


def _draft(db: Session, access: Access) -> PlanVersion:
    plan = get_plan(db, access.patient.id)
    d = draft_for(db, plan.id, access.actor.id) if plan else None
    if d is None:
        raise api_error(409, "NO_DRAFT", "Abra a edição do plano primeiro.")
    return d


@router.post("/draft")
def open_draft(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("edit_plan")
    plan = ensure_plan(db, access.patient)
    existing = draft_for(db, plan.id, access.actor.id)
    variants = variants_map(db, access.patient.id)
    if existing is not None:
        return version_view(db, existing, variants)
    base = latest_published(db, plan.id)
    d = copy_version(
        db, base, plan, number=(base.number + 1) if base else 1, status="draft", author=access.actor,
        author_name=access.actor_label, source="self" if access.is_self else "professional",
        base_number=base.number if base else 0,
    )
    db.commit()
    return version_view(db, d, variants)


@router.delete("/draft")
def discard_draft(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("edit_plan")
    d = _draft(db, access)
    for model in (PlanItem, PlanDay):
        for row in db.scalars(select(model).where(model.version_id == d.id)).all():
            db.delete(row)
    db.flush()
    db.delete(d)
    db.commit()
    return {"ok": True}


class DayIn(BaseModel):
    focus: str = Field(min_length=1, max_length=120)
    note: str | None = Field(None, max_length=1000)


@router.put("/draft/days/{weekday}")
def update_day(weekday: int, body: DayIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("edit_plan")
    if not 0 <= weekday <= 6:
        raise not_found()
    d = _draft(db, access)
    day = version_days(db, d.id).get(weekday)
    if day is None:
        day = PlanDay(version_id=d.id, weekday=weekday, focus=body.focus, note=body.note)
        db.add(day)
    else:
        day.focus = body.focus.strip()
        day.note = body.note
    db.commit()
    return version_view(db, d, variants_map(db, access.patient.id))


class DoseIn(BaseModel):
    sets_min: int | None = Field(None, ge=1, le=20)
    sets_max: int | None = Field(None, ge=1, le=20)
    reps_min: int | None = Field(None, ge=1, le=200)
    reps_max: int | None = Field(None, ge=1, le=200)
    per_side: bool | None = None
    hold_s: int | None = Field(None, ge=1, le=600)
    duration_min_s: int | None = Field(None, ge=60, le=4 * 3600)
    duration_max_s: int | None = Field(None, ge=60, le=4 * 3600)
    rest_s_min: int | None = Field(None, ge=0, le=900)
    rest_s_max: int | None = Field(None, ge=0, le=900)
    load_kg: Decimal | None = Field(None, ge=0, le=1000)
    load_note: str | None = Field(None, max_length=160)
    warmup_s: int | None = Field(None, ge=0, le=3600)
    optional: bool | None = None
    notes: str | None = Field(None, max_length=1000)


def _apply_dose(item: PlanItem, data: dict) -> None:
    for f in DOSE_FIELDS:
        if f in data:
            setattr(item, f, data[f])
    for lo, hi in (("sets_min", "sets_max"), ("reps_min", "reps_max"), ("duration_min_s", "duration_max_s"), ("rest_s_min", "rest_s_max")):
        a, b = getattr(item, lo), getattr(item, hi)
        if a is not None and b is None:
            setattr(item, hi, a)
        elif b is not None and a is None:
            setattr(item, lo, b)
        elif a is not None and b is not None and a > b:
            raise api_error(422, "INVALID_RANGE", "O mínimo não pode ser maior que o máximo.")
    if item.per_side is None:
        item.per_side = False
    if item.optional is None:
        item.optional = False


class ItemIn(DoseIn):
    weekday: int = Field(ge=0, le=6)
    variant_id: str


@router.post("/draft/items")
def add_item(body: ItemIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("edit_plan")
    d = _draft(db, access)
    variants = variants_map(db, access.patient.id)
    v = variants.get(body.variant_id)
    if v is None:
        raise not_found("Exercício não encontrado.")
    same_day = [i for i in version_items(db, d.id) if i.weekday == body.weekday]
    item = PlanItem(version_id=d.id, weekday=body.weekday, position=(max((i.position for i in same_day), default=-1) + 1), variant_id=v.id)
    data = body.model_dump(exclude_unset=True, exclude={"weekday", "variant_id"})
    if not data:
        if v.dose_kind == "duration":
            data = {"duration_min_s": 1200, "duration_max_s": 1800}
        elif v.dose_kind == "hold":
            data = {"sets_min": 1, "sets_max": 1, "reps_min": 5, "reps_max": 5, "hold_s": 3, "rest_s_min": 30, "rest_s_max": 60}
        else:
            data = {"sets_min": 2, "sets_max": 2, "reps_min": 10, "reps_max": 12, "rest_s_min": 90, "rest_s_max": 120}
    _apply_dose(item, data)
    db.add(item)
    db.commit()
    return version_view(db, d, variants)


class ItemPatch(DoseIn):
    weekday: int | None = Field(None, ge=0, le=6)


@router.patch("/draft/items/{item_id}")
def patch_item(item_id: str, body: ItemPatch, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("edit_plan")
    d = _draft(db, access)
    item = db.get(PlanItem, item_id)
    if item is None or item.version_id != d.id:
        raise not_found()
    data = body.model_dump(exclude_unset=True)
    if "weekday" in data and data["weekday"] is not None and data["weekday"] != item.weekday:
        same_day = [i for i in version_items(db, d.id) if i.weekday == data["weekday"]]
        item.weekday = data["weekday"]
        item.position = max((i.position for i in same_day), default=-1) + 1
    data.pop("weekday", None)
    _apply_dose(item, data)
    db.commit()
    return version_view(db, d, variants_map(db, access.patient.id))


@router.delete("/draft/items/{item_id}")
def delete_item(item_id: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("edit_plan")
    d = _draft(db, access)
    item = db.get(PlanItem, item_id)
    if item is None or item.version_id != d.id:
        raise not_found()
    db.delete(item)
    db.commit()
    return version_view(db, d, variants_map(db, access.patient.id))


class MoveIn(BaseModel):
    direction: Literal["up", "down"]


@router.post("/draft/items/{item_id}/move")
def move_item(item_id: str, body: MoveIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("edit_plan")
    d = _draft(db, access)
    item = db.get(PlanItem, item_id)
    if item is None or item.version_id != d.id:
        raise not_found()
    same_day = sorted([i for i in version_items(db, d.id) if i.weekday == item.weekday], key=lambda i: i.position)
    for idx, it in enumerate(same_day):
        it.position = idx
    idx = next(i for i, it in enumerate(same_day) if it.id == item.id)
    swap = idx - 1 if body.direction == "up" else idx + 1
    if 0 <= swap < len(same_day):
        same_day[idx].position, same_day[swap].position = same_day[swap].position, same_day[idx].position
    db.commit()
    return version_view(db, d, variants_map(db, access.patient.id))


@router.get("/draft/diff")
def draft_diff(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("edit_plan")
    d = _draft(db, access)
    plan = get_plan(db, access.patient.id)
    latest = latest_published(db, plan.id)
    base = db.scalar(select(PlanVersion).where(PlanVersion.plan_id == plan.id, PlanVersion.number == d.base_number, PlanVersion.status == "published"))
    variants = variants_map(db, access.patient.id)
    return {
        "base_number": d.base_number,
        "latest_number": latest.number if latest else 0,
        "conflict": bool(latest and latest.number != d.base_number),
        "changes": diff_versions(db, base, d, variants),
    }


class PublishIn(BaseModel):
    effective_from: date
    note: str | None = Field(None, max_length=1000)


@router.post("/draft/publish")
def publish(body: PublishIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("edit_plan")
    d = _draft(db, access)
    plan = get_plan(db, access.patient.id)
    latest = latest_published(db, plan.id)
    variants = variants_map(db, access.patient.id)
    if latest is not None and latest.number != d.base_number:
        raise api_error(
            409,
            "VERSION_CONFLICT",
            f"O plano mudou enquanto você editava (versão {latest.number} publicada por {latest.author_name}).",
            current={"number": latest.number, "author_name": latest.author_name, "published_at": latest.published_at},
            changes=diff_versions(db, db.scalar(select(PlanVersion).where(PlanVersion.plan_id == plan.id, PlanVersion.number == d.base_number, PlanVersion.status == "published")), latest, variants),
        )
    today = local_today(access.patient.timezone)
    if body.effective_from < today:
        raise api_error(422, "INVALID_DATE", "A vigência começa hoje ou em uma data futura.")
    from ..clock import utcnow

    d.status = "published"
    d.number = (latest.number + 1) if latest else 1
    d.effective_from = body.effective_from
    d.note = body.note
    d.published_at = utcnow()
    audit(db, access.actor, "plan_published", patient_id=access.patient.id, ref_type="plan_version", ref_id=d.id, number=d.number)
    db.commit()
    return version_view(db, d, variants)


@router.post("/versions/{number}/restore")
def restore_version(number: int, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    """Copia o conteúdo de uma versão antiga para um rascunho. Restrições vigentes
    continuam prevalecendo sobre qualquer item restaurado."""
    access.require("edit_plan")
    plan = get_plan(db, access.patient.id)
    old = db.scalar(select(PlanVersion).where(PlanVersion.plan_id == plan.id, PlanVersion.number == number, PlanVersion.status == "published")) if plan else None
    if old is None:
        raise not_found("Versão não encontrada.")
    existing = draft_for(db, plan.id, access.actor.id)
    if existing is not None:
        for model in (PlanItem, PlanDay):
            for row in db.scalars(select(model).where(model.version_id == existing.id)).all():
                db.delete(row)
        db.flush()
        db.delete(existing)
        db.flush()
    latest = latest_published(db, plan.id)
    d = copy_version(
        db, old, plan, number=latest.number + 1, status="draft", author=access.actor, author_name=access.actor_label,
        source="self" if access.is_self else "professional", base_number=latest.number,
        note=f"Restaurada da versão {number}.",
    )
    db.commit()
    return version_view(db, d, variants_map(db, access.patient.id))
