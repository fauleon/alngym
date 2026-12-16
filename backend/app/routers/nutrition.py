from __future__ import annotations

from collections import defaultdict
from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..clock import local_today
from ..db import get_db
from ..errors import api_error, not_found
from ..foods import MEAL_KEYS, MEALS
from ..models import Food, MealCheck, MealEntry, MealPlan, NutritionTarget, User, WaterLog
from ..security import SPECIALTY_LABEL, Access, active_user, audit, get_access
from ..seed import fold

router = APIRouter(prefix="/api", tags=["nutrition"])


def food_dict(f: Food) -> dict:
    return {
        "id": f.id,
        "name": f.name,
        "group": f.group_label,
        "kcal": f.kcal,
        "protein": f.protein,
        "carbs": f.carbs,
        "fat": f.fat,
        "fiber": f.fiber,
        "portion_name": f.portion_name,
        "portion_g": f.portion_g,
        "source": f.source,
        "custom": f.owner_id is not None,
    }


@router.get("/foods")
def search_foods(q: str = "", limit: int = Query(30, ge=1, le=80), user: User = Depends(active_user), db: Session = Depends(get_db)):
    owner = user.id if user.role == "athlete" else None
    base = select(Food).where(or_(Food.owner_id.is_(None), Food.owner_id == owner))
    tokens = [t for t in fold(q).split() if t]
    for t in tokens:
        base = base.where(Food.search_name.like(f"%{t}%"))
    rows = db.scalars(base.limit(400)).all()
    rows = sorted(rows, key=lambda f: (f.owner_id is None, not f.search_name.startswith(tokens[0]) if tokens else False, len(f.name)))
    return [food_dict(f) for f in rows[:limit]]


class FoodIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    kcal: float = Field(ge=0, le=1000)
    protein: float = Field(0, ge=0, le=100)
    carbs: float = Field(0, ge=0, le=100)
    fat: float = Field(0, ge=0, le=100)
    fiber: float | None = Field(None, ge=0, le=100)
    portion_name: str | None = Field(None, max_length=80)
    portion_g: float | None = Field(None, gt=0, le=5000)


@router.post("/p/{pid}/foods")
def create_food(body: FoodIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("log_nutrition")
    f = Food(owner_id=access.patient.id, search_name=fold(body.name), group_label="Meus alimentos", source="usuario", **body.model_dump())
    db.add(f)
    db.commit()
    return food_dict(f)


def entry_dict(e: MealEntry) -> dict:
    return {
        "id": e.id,
        "meal": e.meal,
        "food_id": e.food_id,
        "name": e.name,
        "grams": e.grams,
        "kcal": round(e.kcal, 1),
        "protein": round(e.protein, 1),
        "carbs": round(e.carbs, 1),
        "fat": round(e.fat, 1),
        "created_at": e.created_at,
    }


def target_dict(t: NutritionTarget | None) -> dict | None:
    if t is None:
        return None
    if t.source == "professional":
        label = f"Definida por {t.author_name}" + (f" · {SPECIALTY_LABEL.get('nutricionista')}" if t.author_name else "")
    elif t.source == "default":
        label = "Meta padrão · ajuste com sua nutricionista"
    else:
        label = "Definida por você" + (f" · orientação de {t.author_name}" if t.author_name else "")
    return {
        "id": t.id,
        "kcal": t.kcal,
        "protein_g": t.protein_g,
        "carbs_g": t.carbs_g,
        "fat_g": t.fat_g,
        "water_ml": t.water_ml,
        "source": t.source,
        "source_label": label,
        "author_name": t.author_name,
        "note": t.note,
        "created_at": t.created_at,
    }


def meal_plan_dict(mp: MealPlan | None) -> dict | None:
    if mp is None:
        return None
    return {
        "id": mp.id,
        "title": mp.title,
        "meals": mp.meals or [],
        "supplements": mp.supplements or [],
        "notes": mp.notes,
        "source": mp.source,
        "source_label": f"Publicado por {mp.author_name}" if mp.source == "professional" else ("Registrado por você" + (f" · orientação de {mp.author_name}" if mp.author_name else "")),
        "valid_from": mp.valid_from,
        "created_at": mp.created_at,
    }


def _active_target(db: Session, pid: str) -> NutritionTarget | None:
    return db.scalar(select(NutritionTarget).where(NutritionTarget.patient_id == pid, NutritionTarget.active.is_(True)).order_by(NutritionTarget.created_at.desc()))


def _active_plan(db: Session, pid: str) -> MealPlan | None:
    return db.scalar(select(MealPlan).where(MealPlan.patient_id == pid, MealPlan.active.is_(True)).order_by(MealPlan.created_at.desc()))


@router.get("/p/{pid}/nutrition/day/{d}")
def nutrition_day(d: date, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("nutrition_read")
    pid = access.patient.id
    entries = db.scalars(select(MealEntry).where(MealEntry.patient_id == pid, MealEntry.local_date == d).order_by(MealEntry.created_at)).all()
    water = db.scalars(select(WaterLog).where(WaterLog.patient_id == pid, WaterLog.local_date == d).order_by(WaterLog.created_at)).all()
    checks = db.scalars(select(MealCheck).where(MealCheck.patient_id == pid, MealCheck.local_date == d)).all()
    totals = {"kcal": 0.0, "protein": 0.0, "carbs": 0.0, "fat": 0.0}
    by_meal: dict[str, list] = defaultdict(list)
    for e in entries:
        by_meal[e.meal].append(entry_dict(e))
        for k in totals:
            totals[k] += getattr(e, k)
    return {
        "date": d,
        "today": local_today(access.patient.timezone),
        "meals": [{"key": k, "label": label, "entries": by_meal.get(k, [])} for k, label in MEALS],
        "totals": {k: round(v, 1) for k, v in totals.items()},
        "water_ml": sum(w.ml for w in water),
        "water_logs": [{"id": w.id, "ml": w.ml, "created_at": w.created_at} for w in water],
        "target": target_dict(_active_target(db, pid)),
        "meal_plan": meal_plan_dict(_active_plan(db, pid)),
        "checks": {c.ref: c.status for c in checks},
    }


class MealIn(BaseModel):
    client_uuid: str = Field(min_length=8, max_length=64)
    local_date: date | None = None
    meal: str
    food_id: str | None = None
    name: str | None = Field(None, max_length=160)
    grams: float = Field(gt=0, le=5000)
    kcal: float | None = Field(None, ge=0, le=20000)
    protein: float | None = Field(None, ge=0, le=2000)
    carbs: float | None = Field(None, ge=0, le=2000)
    fat: float | None = Field(None, ge=0, le=2000)


@router.post("/p/{pid}/meals")
def add_meal(body: MealIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("log_nutrition")
    pid = access.patient.id
    dup = db.scalar(select(MealEntry).where(MealEntry.client_uuid == body.client_uuid))
    if dup is not None:
        if dup.patient_id != pid:
            raise api_error(409, "IDEMPOTENCY_CONFLICT", "Registro duplicado.")
        return entry_dict(dup)
    if body.meal not in MEAL_KEYS:
        raise api_error(422, "INVALID_MEAL", "Refeição inválida.")
    if body.food_id:
        f = db.get(Food, body.food_id)
        if f is None or (f.owner_id not in (None, pid)):
            raise not_found("Alimento não encontrado.")
        factor = body.grams / 100.0
        e = MealEntry(
            patient_id=pid, local_date=body.local_date or local_today(access.patient.timezone), meal=body.meal, food_id=f.id,
            name=f.name, grams=body.grams, kcal=f.kcal * factor, protein=f.protein * factor, carbs=f.carbs * factor,
            fat=f.fat * factor, client_uuid=body.client_uuid,
        )
    else:
        if not body.name or body.kcal is None:
            raise api_error(422, "MANUAL_REQUIRED", "Informe nome e calorias do item.")
        e = MealEntry(
            patient_id=pid, local_date=body.local_date or local_today(access.patient.timezone), meal=body.meal,
            name=body.name.strip(), grams=body.grams, kcal=body.kcal, protein=body.protein or 0, carbs=body.carbs or 0,
            fat=body.fat or 0, client_uuid=body.client_uuid,
        )
    db.add(e)
    db.commit()
    return entry_dict(e)


@router.delete("/p/{pid}/meals/{eid}")
def delete_meal(eid: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("log_nutrition")
    e = db.get(MealEntry, eid)
    if e is None or e.patient_id != access.patient.id:
        raise not_found()
    db.delete(e)
    db.commit()
    return {"ok": True}


@router.get("/p/{pid}/foods/recent")
def recent_foods(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("log_nutrition")
    rows = db.scalars(
        select(MealEntry).where(MealEntry.patient_id == access.patient.id, MealEntry.food_id.is_not(None)).order_by(MealEntry.created_at.desc()).limit(60)
    ).all()
    seen, out = set(), []
    for e in rows:
        if e.food_id in seen:
            continue
        seen.add(e.food_id)
        f = db.get(Food, e.food_id)
        if f:
            out.append({**food_dict(f), "last_grams": e.grams})
        if len(out) >= 12:
            break
    return out


class WaterIn(BaseModel):
    client_uuid: str = Field(min_length=8, max_length=64)
    ml: int = Field(ge=50, le=3000)
    local_date: date | None = None


@router.post("/p/{pid}/water")
def add_water(body: WaterIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("log_nutrition")
    dup = db.scalar(select(WaterLog).where(WaterLog.client_uuid == body.client_uuid))
    if dup is None:
        db.add(WaterLog(patient_id=access.patient.id, local_date=body.local_date or local_today(access.patient.timezone), ml=body.ml, client_uuid=body.client_uuid))
        db.commit()
    d = body.local_date or local_today(access.patient.timezone)
    total = sum(w.ml for w in db.scalars(select(WaterLog).where(WaterLog.patient_id == access.patient.id, WaterLog.local_date == d)).all())
    return {"water_ml": total}


@router.delete("/p/{pid}/water/{wid}")
def delete_water(wid: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("log_nutrition")
    w = db.get(WaterLog, wid)
    if w is None or w.patient_id != access.patient.id:
        raise not_found()
    db.delete(w)
    db.commit()
    return {"ok": True}


class TargetIn(BaseModel):
    kcal: int | None = Field(None, ge=500, le=10000)
    protein_g: int | None = Field(None, ge=0, le=600)
    carbs_g: int | None = Field(None, ge=0, le=1500)
    fat_g: int | None = Field(None, ge=0, le=500)
    water_ml: int | None = Field(None, ge=500, le=10000)
    author_name: str | None = Field(None, max_length=120)
    note: str | None = Field(None, max_length=1000)


@router.get("/p/{pid}/nutrition/targets")
def get_targets(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("nutrition_read")
    return target_dict(_active_target(db, access.patient.id))


@router.put("/p/{pid}/nutrition/targets")
def put_targets(body: TargetIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("edit_nutrition")
    pid = access.patient.id
    for t in db.scalars(select(NutritionTarget).where(NutritionTarget.patient_id == pid, NutritionTarget.active.is_(True))).all():
        t.active = False
    t = NutritionTarget(
        patient_id=pid, kcal=body.kcal, protein_g=body.protein_g, carbs_g=body.carbs_g, fat_g=body.fat_g, water_ml=body.water_ml,
        source="self" if access.is_self else "professional",
        author_name=body.author_name if access.is_self else access.actor.display_name,
        author_id=None if access.is_self else access.actor.id, note=body.note,
    )
    db.add(t)
    audit(db, access.actor, "nutrition_targets_updated", patient_id=pid)
    db.commit()
    return target_dict(t)


class PlanMealIn(BaseModel):
    key: str = Field(min_length=1, max_length=30)
    label: str = Field(min_length=1, max_length=60)
    time: str | None = Field(None, max_length=10)
    items: list[str] = []
    notes: str | None = Field(None, max_length=500)


class SupplementIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    dose: str | None = Field(None, max_length=60)
    time: str | None = Field(None, max_length=60)


class MealPlanIn(BaseModel):
    title: str = Field("Plano alimentar", max_length=160)
    meals: list[PlanMealIn] = []
    supplements: list[SupplementIn] = []
    notes: str | None = Field(None, max_length=3000)
    author_name: str | None = Field(None, max_length=120)


@router.get("/p/{pid}/meal-plan")
def get_meal_plan(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("nutrition_read")
    return meal_plan_dict(_active_plan(db, access.patient.id))


@router.put("/p/{pid}/meal-plan")
def put_meal_plan(body: MealPlanIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("edit_nutrition")
    pid = access.patient.id
    for mp in db.scalars(select(MealPlan).where(MealPlan.patient_id == pid, MealPlan.active.is_(True))).all():
        mp.active = False
    mp = MealPlan(
        patient_id=pid, title=body.title, meals=[m.model_dump() for m in body.meals],
        supplements=[s.model_dump() for s in body.supplements], notes=body.notes,
        source="self" if access.is_self else "professional",
        author_name=body.author_name if access.is_self else access.actor.display_name,
        author_id=None if access.is_self else access.actor.id, valid_from=local_today(access.patient.timezone),
    )
    db.add(mp)
    audit(db, access.actor, "meal_plan_published", patient_id=pid)
    db.commit()
    return meal_plan_dict(mp)


class CheckIn_(BaseModel):
    local_date: date | None = None
    ref: str = Field(min_length=1, max_length=120)
    status: Literal["seguido", "parcial", "nao", "limpar"]


@router.post("/p/{pid}/meal-checks")
def meal_check(body: CheckIn_, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("log_nutrition")
    pid = access.patient.id
    d = body.local_date or local_today(access.patient.timezone)
    row = db.scalar(select(MealCheck).where(MealCheck.patient_id == pid, MealCheck.local_date == d, MealCheck.ref == body.ref))
    if body.status == "limpar":
        if row is not None:
            db.delete(row)
    elif row is None:
        db.add(MealCheck(patient_id=pid, local_date=d, ref=body.ref, status=body.status))
    else:
        row.status = body.status
    db.commit()
    return {"ok": True}


@router.get("/p/{pid}/nutrition/summary")
def nutrition_summary(
    frm: date | None = Query(None, alias="from"),
    to: date | None = None,
    access: Access = Depends(get_access),
    db: Session = Depends(get_db),
):
    access.need("nutrition_read")
    pid = access.patient.id
    today = local_today(access.patient.timezone)
    to = to or today
    frm = frm or (to - timedelta(days=13))
    if (to - frm).days > 370:
        raise api_error(422, "RANGE_TOO_LARGE", "Escolha um período de até 1 ano.")
    entries = db.scalars(select(MealEntry).where(MealEntry.patient_id == pid, MealEntry.local_date >= frm, MealEntry.local_date <= to)).all()
    water = db.scalars(select(WaterLog).where(WaterLog.patient_id == pid, WaterLog.local_date >= frm, WaterLog.local_date <= to)).all()
    checks = db.scalars(select(MealCheck).where(MealCheck.patient_id == pid, MealCheck.local_date >= frm, MealCheck.local_date <= to)).all()
    days = {}
    d = frm
    while d <= to:
        days[d] = {"date": d, "kcal": None, "protein": None, "carbs": None, "fat": None, "water_ml": None, "plan_followed": 0, "plan_checked": 0}
        d += timedelta(days=1)
    for e in entries:
        row = days[e.local_date]
        for k in ("kcal", "protein", "carbs", "fat"):
            row[k] = round((row[k] or 0) + getattr(e, k), 1)
    for w in water:
        row = days[w.local_date]
        row["water_ml"] = (row["water_ml"] or 0) + w.ml
    for c in checks:
        row = days[c.local_date]
        row["plan_checked"] += 1
        if c.status == "seguido":
            row["plan_followed"] += 1
    logged = [r for r in days.values() if r["kcal"] is not None]
    watered = [r for r in days.values() if r["water_ml"] is not None]

    def avg(rows, k):
        return round(sum(r[k] for r in rows) / len(rows), 1) if rows else None

    return {
        "from": frm,
        "to": to,
        "days": list(days.values()),
        "averages": {
            "kcal": avg(logged, "kcal"),
            "protein": avg(logged, "protein"),
            "carbs": avg(logged, "carbs"),
            "fat": avg(logged, "fat"),
            "water_ml": avg(watered, "water_ml"),
            "days_logged": len(logged),
        },
        "target": target_dict(_active_target(db, pid)),
    }
