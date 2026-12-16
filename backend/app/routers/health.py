from __future__ import annotations

from collections import defaultdict
from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..catalog import REGION_LABELS
from ..clock import local_date_of, local_today, monday_of, utcnow
from ..db import get_db
from ..decision import RED_FLAGS, PatientContext, clearance_source_label, restriction_source_label
from ..errors import api_error, not_found
from ..models import (
    Appointment,
    BodyMetric,
    CareProfessional,
    CheckIn,
    FunctionActivity,
    FunctionRating,
    Review,
    SafetyHold,
    SessionItem,
    SetLog,
    WorkoutSession,
)
from ..plans import effective_version, get_plan, to_float, version_items
from ..security import Access, get_access
from ..views import variants_map
from .nutrition import nutrition_summary

router = APIRouter(prefix="/api/p/{pid}", tags=["health"])

BODY_KINDS = {
    "weight_kg": ("Peso", "kg", 20, 400),
    "body_fat_pct": ("Gordura corporal", "%", 2, 70),
    "waist_cm": ("Cintura", "cm", 30, 250),
    "hip_cm": ("Quadril", "cm", 30, 250),
    "chest_cm": ("Peito", "cm", 30, 250),
    "arm_cm": ("Braço", "cm", 10, 100),
    "thigh_cm": ("Coxa", "cm", 20, 150),
    "resting_hr": ("FC de repouso", "bpm", 25, 200),
    "sleep_h": ("Sono", "h", 0, 24),
    "steps": ("Passos", "passos", 0, 100000),
}


def _can_view_health(access: Access) -> None:
    c = access.can()
    if not (c["view_health"] or c["view_training"] or c["view_nutrition"]):
        raise not_found()


@router.get("/body")
def list_body(
    kind: str | None = None,
    frm: date | None = Query(None, alias="from"),
    to: date | None = None,
    access: Access = Depends(get_access),
    db: Session = Depends(get_db),
):
    access.need("health_read")
    q = select(BodyMetric).where(BodyMetric.patient_id == access.patient.id)
    if kind:
        q = q.where(BodyMetric.kind == kind)
    if frm:
        q = q.where(BodyMetric.local_date >= frm)
    if to:
        q = q.where(BodyMetric.local_date <= to)
    rows = db.scalars(q.order_by(BodyMetric.local_date.desc(), BodyMetric.created_at.desc()).limit(1000)).all()
    return {
        "kinds": [{"id": k, "label": v[0], "unit": v[1]} for k, v in BODY_KINDS.items()],
        "items": [{"id": r.id, "local_date": r.local_date, "kind": r.kind, "value": r.value, "note": r.note} for r in rows],
    }


class BodyIn(BaseModel):
    kind: str
    value: float
    local_date: date | None = None
    note: str | None = Field(None, max_length=500)


@router.post("/body")
def add_body(body: BodyIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need_self()
    spec = BODY_KINDS.get(body.kind)
    if spec is None:
        raise api_error(422, "INVALID_KIND", "Medida desconhecida.")
    if not (spec[2] <= body.value <= spec[3]):
        raise api_error(422, "OUT_OF_RANGE", f"Valor fora do intervalo esperado para {spec[0].lower()}.")
    today = local_today(access.patient.timezone)
    d = body.local_date or today
    if d > today:
        raise api_error(422, "INVALID_DATE", "A data não pode estar no futuro.")
    r = BodyMetric(patient_id=access.patient.id, local_date=d, kind=body.kind, value=body.value, note=body.note)
    db.add(r)
    db.commit()
    return {"id": r.id, "local_date": r.local_date, "kind": r.kind, "value": r.value, "note": r.note}


@router.delete("/body/{mid}")
def delete_body(mid: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need_self()
    r = db.get(BodyMetric, mid)
    if r is None or r.patient_id != access.patient.id:
        raise not_found()
    db.delete(r)
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------- função no dia a dia


@router.get("/function")
def get_function(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("health_read")
    pid = access.patient.id
    today = local_today(access.patient.timezone)
    acts = db.scalars(select(FunctionActivity).where(FunctionActivity.patient_id == pid, FunctionActivity.active.is_(True)).order_by(FunctionActivity.created_at)).all()
    since = monday_of(today) - timedelta(weeks=15)
    ratings = db.scalars(select(FunctionRating).where(FunctionRating.patient_id == pid, FunctionRating.week_start >= since)).all()
    by_act: dict[str, dict] = defaultdict(dict)
    for r in ratings:
        by_act[r.activity_id][r.week_start.isoformat()] = r.score
    weeks = [(monday_of(today) - timedelta(weeks=i)) for i in range(15, -1, -1)]
    return {
        "week_start": monday_of(today),
        "weeks": weeks,
        "activities": [
            {"id": a.id, "name": a.name, "ratings": [{"week_start": w, "score": by_act[a.id].get(w.isoformat())} for w in weeks]}
            for a in acts
        ],
    }


class ActivityIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)


@router.post("/function/activities")
def add_activity(body: ActivityIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need_self()
    count = len(db.scalars(select(FunctionActivity.id).where(FunctionActivity.patient_id == access.patient.id, FunctionActivity.active.is_(True))).all())
    if count >= 5:
        raise api_error(422, "TOO_MANY", "Acompanhe no máximo 5 atividades.")
    a = FunctionActivity(patient_id=access.patient.id, name=body.name.strip())
    db.add(a)
    db.commit()
    return {"id": a.id, "name": a.name}


@router.delete("/function/activities/{aid}")
def remove_activity(aid: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need_self()
    a = db.get(FunctionActivity, aid)
    if a is None or a.patient_id != access.patient.id:
        raise not_found()
    a.active = False
    db.commit()
    return {"ok": True}


class RatingItem(BaseModel):
    activity_id: str
    score: int = Field(ge=0, le=10)


class RatingsIn(BaseModel):
    week_start: date | None = None
    ratings: list[RatingItem]


@router.post("/function/ratings")
def rate_function(body: RatingsIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need_self()
    pid = access.patient.id
    week = monday_of(body.week_start or local_today(access.patient.timezone))
    for item in body.ratings:
        a = db.get(FunctionActivity, item.activity_id)
        if a is None or a.patient_id != pid:
            raise not_found()
        row = db.scalar(select(FunctionRating).where(FunctionRating.activity_id == a.id, FunctionRating.week_start == week))
        if row is None:
            db.add(FunctionRating(patient_id=pid, activity_id=a.id, week_start=week, score=item.score))
        else:
            row.score = item.score
    db.commit()
    return {"ok": True, "week_start": week}


# ---------------------------------------------------------------- relatório para consulta


@router.get("/report")
def report(
    frm: date | None = Query(None, alias="from"),
    to: date | None = None,
    access: Access = Depends(get_access),
    db: Session = Depends(get_db),
):
    _can_view_health(access)
    pid = access.patient.id
    today = local_today(access.patient.timezone)
    to = to or today
    frm = frm or (to - timedelta(days=27))
    if frm > to or (to - frm).days > 366:
        raise api_error(422, "INVALID_RANGE", "Período inválido (máximo 1 ano).")
    variants = variants_map(db, pid)
    can = access.can()

    out: dict = {
        "patient": {"name": access.patient.display_name, "regions": [REGION_LABELS.get(r, r) for r in access.patient.regions or []]},
        "from": frm,
        "to": to,
        "generated_at": utcnow(),
        "generated_by": access.actor_label,
    }

    if can["view_training"]:
        sessions = db.scalars(
            select(WorkoutSession).where(WorkoutSession.patient_id == pid, WorkoutSession.local_date >= frm, WorkoutSession.local_date <= to).order_by(WorkoutSession.local_date)
        ).all()
        sids = [s.id for s in sessions]
        sets = db.scalars(select(SetLog).where(SetLog.session_id.in_(sids))).all() if sids else []
        items = db.scalars(select(SessionItem).where(SessionItem.session_id.in_(sids))).all() if sids else []
        plan = get_plan(db, pid)
        planned_days = 0
        trained_days = {s.local_date for s in sessions}
        # Só conta dias previstos a partir da criação da conta.
        d = max(frm, local_date_of(access.patient.created_at, access.patient.timezone) or frm)
        while d <= min(to, today):
            v = effective_version(db, plan.id, d) if plan else None
            if v is not None and any(i.weekday == d.weekday() for i in version_items(db, v.id)):
                planned_days += 1
            d += timedelta(days=1)
        cardio_min = sum((st.duration_s or 0) for st in sets if variants.get(st.variant_id) and variants[st.variant_id].category == "cardio") / 60
        by_variant: dict[str, list] = defaultdict(list)
        session_date = {s.id: s.local_date for s in sessions}
        for st in sets:
            if variants.get(st.variant_id) and variants[st.variant_id].category != "cardio":
                by_variant[st.variant_id].append(st)
        exercises = []
        for vid, sts in by_variant.items():
            dates = sorted({session_date[s.session_id] for s in sts})

            def best(day):
                day_sets = [s for s in sts if session_date[s.session_id] == day]
                loads = [to_float(s.load_kg) for s in day_sets if s.load_kg is not None]
                reps = [s.reps for s in day_sets if s.reps]
                return {"date": day, "sets": len(day_sets), "max_load_kg": max(loads) if loads else None, "max_reps": max(reps) if reps else None}

            exercises.append({"variant_id": vid, "name": variants[vid].name, "sessions": len(dates), "first": best(dates[0]), "last": best(dates[-1])})
        interrupted = [s for s in sessions if s.status == "interrupted"]
        pain_items = [i for i in items if i.stop_reason == "dor"]
        out["training"] = {
            "sessions": len(sessions),
            "finished": sum(1 for s in sessions if s.status == "finished"),
            "interrupted": len(interrupted),
            "planned_days": planned_days,
            "trained_days": len(trained_days),
            "cardio_min": round(cardio_min),
            "total_sets": len([s for s in sets if not (variants.get(s.variant_id) and variants[s.variant_id].category == "cardio")]),
            "exercises": sorted(exercises, key=lambda x: x["name"]),
            "pain_stops": [{"date": session_date[i.session_id], "name": variants[i.variant_id].name if i.variant_id in variants else i.variant_id, "note": i.stop_note} for i in pain_items],
        }
        ctx = PatientContext(db, access, today)
        out["clinical"] = {
            "restrictions": [{"label": r.label, "reason": r.reason, "source": restriction_source_label(r)} for r in ctx.restrictions],
            "clearances": [
                {"name": variants[c.variant_id].name if c.variant_id in variants else c.variant_id, "status": c.status, "conditions": c.conditions, "source": clearance_source_label(c), "valid_until": c.valid_until}
                for c in ctx.clearances.values()
            ],
            "holds": [
                {"created_at": h.created_at, "status": h.status, "reasons": [RED_FLAGS.get(x, x) for x in h.reason_codes or []], "released_at": h.released_at, "evaluator_name": h.evaluator_name, "note": h.release_note}
                for h in db.scalars(select(SafetyHold).where(SafetyHold.patient_id == pid).order_by(SafetyHold.created_at.desc())).all()
                if frm <= h.created_at.date() <= to or h.status == "active"
            ],
            "reviews": [
                {"kind": r.kind, "message": r.message, "status": r.status, "created_at": r.created_at, "resolution": r.resolution}
                for r in db.scalars(select(Review).where(Review.patient_id == pid).order_by(Review.created_at.desc())).all()
                if r.status == "open" or frm <= r.created_at.date() <= to
            ],
        }

    if can["view_health"] or can["view_training"]:
        checkins = db.scalars(select(CheckIn).where(CheckIn.patient_id == pid, CheckIn.local_date >= frm, CheckIn.local_date <= to).order_by(CheckIn.created_at)).all()
        series: dict[str, dict] = defaultdict(dict)
        for c in checkins:
            for region, info in (c.regions or {}).items():
                if info and info.get("pain") is not None:
                    series[region][c.local_date.isoformat()] = info["pain"]
        out["symptoms"] = {
            "checkins": len(checkins),
            "worse_reports": sum(1 for c in checkins for info in (c.regions or {}).values() if (info or {}).get("status") in ("pior", "novo")),
            "pain_series": {REGION_LABELS.get(r, r): [{"date": k, "pain": v} for k, v in sorted(vals.items())] for r, vals in series.items()},
        }

    if can["view_health"]:
        metrics = db.scalars(select(BodyMetric).where(BodyMetric.patient_id == pid, BodyMetric.local_date <= to).order_by(BodyMetric.local_date)).all()
        body = {}
        for kind, (label, unit, _lo, _hi) in BODY_KINDS.items():
            vals = [mm for mm in metrics if mm.kind == kind]
            in_range = [mm for mm in vals if mm.local_date >= frm]
            if not vals:
                continue
            first = in_range[0] if in_range else vals[-1]
            last = vals[-1]
            body[kind] = {"label": label, "unit": unit, "first": {"date": first.local_date, "value": first.value}, "last": {"date": last.local_date, "value": last.value}}
        out["body"] = body
        fn = get_function(access, db)
        out["function"] = [
            {
                "name": a["name"],
                "scores": [r for r in a["ratings"] if r["score"] is not None and frm - timedelta(days=6) <= r["week_start"] <= to],
            }
            for a in fn["activities"]
        ]

    if can["view_nutrition"]:
        out["nutrition"] = nutrition_summary(frm=frm, to=to, access=access, db=db)

    appts = db.scalars(select(Appointment).where(Appointment.patient_id == pid, Appointment.starts_at >= utcnow(), Appointment.status == "agendada").order_by(Appointment.starts_at).limit(5)).all()
    pros = {p.id: p for p in db.scalars(select(CareProfessional).where(CareProfessional.patient_id == pid)).all()}
    out["upcoming"] = [
        {"starts_at": a.starts_at, "professional": pros[a.professional_id].name if a.professional_id in pros else None, "reason": a.reason, "questions": a.questions}
        for a in appts
    ]
    return out


@router.get("/symptoms")
def symptom_history(
    frm: date | None = Query(None, alias="from"),
    to: date | None = None,
    access: Access = Depends(get_access),
    db: Session = Depends(get_db),
):
    _can_view_health(access)
    today = local_today(access.patient.timezone)
    to = to or today
    frm = frm or (to - timedelta(days=41))
    rows = db.scalars(
        select(CheckIn).where(CheckIn.patient_id == access.patient.id, CheckIn.local_date >= frm, CheckIn.local_date <= to).order_by(CheckIn.created_at)
    ).all()
    days = []
    d = frm
    by_day: dict[date, list] = defaultdict(list)
    for c in rows:
        by_day[c.local_date].append(c)
    regions = list(access.patient.regions or []) or ["lombar"]
    while d <= to:
        entry = {"date": d}
        for r in regions:
            vals = [(c.regions or {}).get(r, {}) for c in by_day.get(d, [])]
            pains = [v.get("pain") for v in vals if v and v.get("pain") is not None]
            statuses = [v.get("status") for v in vals if v and v.get("status")]
            entry[r] = {"pain": max(pains) if pains else None, "status": statuses[-1] if statuses else None}
        days.append(entry)
        d += timedelta(days=1)
    return {
        "from": frm,
        "to": to,
        "regions": [{"id": r, "label": REGION_LABELS.get(r, r)} for r in regions],
        "days": days,
        "checkins": [
            {
                "id": c.id, "local_date": c.local_date, "moment": c.moment, "regions": c.regions or {},
                "red_flags": [RED_FLAGS.get(x, x) for x in c.red_flags or []], "note": c.note, "created_at": c.created_at,
            }
            for c in reversed(rows)
        ][:120],
    }


@router.get("/red-flags")
def red_flags(access: Access = Depends(get_access)):
    return [{"code": k, "label": v} for k, v in RED_FLAGS.items()]
