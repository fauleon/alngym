"""Montagem das respostas: semana, dia, item, sessão. Toda cor sai de decide()."""
from __future__ import annotations

from collections import defaultdict
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from .catalog import ACTIVITY_LABELS
from .clock import local_date_of, utcnow, weekday_plain
from .decision import PatientContext, decide, restriction_matches, restriction_source_label
from .models import (
    CheckIn,
    ExerciseVariant,
    Gym,
    PlanItem,
    PlanVersion,
    SafetyHold,
    SessionItem,
    SetLog,
    User,
    WorkoutSession,
)
from .plans import dose_dict, effective_version, get_plan, to_float, version_days, version_items


def variants_map(db: Session, patient_id: str | None = None) -> dict[str, ExerciseVariant]:
    q = select(ExerciseVariant)
    rows = db.scalars(q).all()
    return {v.id: v for v in rows if v.owner_id is None or v.owner_id == patient_id}


def variant_brief(v: ExerciseVariant) -> dict:
    return {
        "id": v.id,
        "name": v.name,
        "alias": v.alias,
        "group": v.group_label,
        "equipment": v.equipment,
        "category": v.category,
        "dose_kind": v.dose_kind,
        "figure": v.figure or v.id,
        "muscles": v.muscles or [],
        "side_label": v.side_label,
        "custom": v.owner_id is not None,
    }


def variant_full(v: ExerciseVariant) -> dict:
    return {
        **variant_brief(v),
        "regions": v.regions or [],
        "activities": v.activities or [],
        "activity_labels": [ACTIVITY_LABELS.get(a, a) for a in (v.activities or [])],
        "setup": v.setup or [],
        "execution": v.execution or [],
        "breathing": v.breathing,
        "cues": v.cues or [],
        "markers": v.markers or [],
        "safety": v.safety,
        "alternatives": v.alternatives or [],
        "content_version": v.content_version,
    }


def hold_dict(h: SafetyHold | None) -> dict | None:
    if h is None:
        return None
    return {
        "id": h.id,
        "status": h.status,
        "reason_codes": h.reason_codes or [],
        "instruction": h.instruction,
        "created_at": h.created_at,
        "released_at": h.released_at,
        "released_by_name": h.released_by_name,
        "evaluator_name": h.evaluator_name,
        "evaluated_on": h.evaluated_on,
        "release_note": h.release_note,
    }


def item_view(ctx: PatientContext, item: PlanItem, variant: ExerciseVariant, progress: dict | None = None) -> dict:
    return {
        "id": item.id,
        "key": item.item_key,
        "weekday": item.weekday,
        "position": item.position,
        "optional": item.optional,
        "notes": item.notes,
        "variant": variant_brief(variant),
        "dose": dose_dict(item, variant),
        "decision": decide(ctx, variant, item).as_dict(),
        "progress": progress or {"sets_done": 0, "minutes_done": 0},
    }


def suspended_list(ctx: PatientContext, variants: dict[str, ExerciseVariant]) -> list[dict]:
    out = []
    for r in ctx.restrictions:
        affected = [variant_brief(v) for v in variants.values() if restriction_matches(r, v)]
        out.append(
            {
                "id": r.id,
                "label": r.label,
                "reason": r.reason,
                "target_type": r.target_type,
                "target": r.target,
                "source_label": restriction_source_label(r),
                "valid_until": r.valid_until,
                "variants": affected,
            }
        )
    return out


def _session_stats(db: Session, sessions: list[WorkoutSession], variants: dict[str, ExerciseVariant]):
    """Séries e minutos por (data, variante) e status dos itens por data."""
    ids = [s.id for s in sessions]
    sets_by_day: dict[tuple, int] = defaultdict(int)
    minutes_by_day: dict[tuple, float] = defaultdict(float)
    item_status_by_day: dict[date, list[str]] = defaultdict(list)
    if not ids:
        return sets_by_day, minutes_by_day, item_status_by_day
    by_id = {s.id: s for s in sessions}
    for st in db.scalars(select(SetLog).where(SetLog.session_id.in_(ids))).all():
        key = (st.local_date, st.variant_id)
        sets_by_day[key] += 1
        if st.duration_s:
            minutes_by_day[key] += st.duration_s / 60
    for it in db.scalars(select(SessionItem).where(SessionItem.session_id.in_(ids))).all():
        s = by_id[it.session_id]
        item_status_by_day[s.local_date].append(it.status)
    return sets_by_day, minutes_by_day, item_status_by_day


def session_brief(s: WorkoutSession) -> dict:
    return {
        "id": s.id,
        "local_date": s.local_date,
        "status": s.status,
        "started_at": s.started_at,
        "finished_at": s.finished_at,
    }


def build_week(db: Session, ctx: PatientContext, start: date, draft: PlanVersion | None = None) -> dict:
    patient: User = ctx.patient
    today = ctx.today
    end = start + timedelta(days=6)
    variants = variants_map(db, patient.id)
    plan = get_plan(db, patient.id)

    sessions = list(
        db.scalars(
            select(WorkoutSession)
            .where(
                WorkoutSession.patient_id == patient.id,
                WorkoutSession.local_date >= start,
                WorkoutSession.local_date <= end,
            )
            .order_by(WorkoutSession.started_at)
        ).all()
    )
    sets_by_day, minutes_by_day, status_by_day = _session_stats(db, sessions, variants)
    sessions_by_day: dict[date, list[WorkoutSession]] = defaultdict(list)
    for s in sessions:
        sessions_by_day[s.local_date].append(s)

    version_cache: dict[str, tuple] = {}

    def version_data(v: PlanVersion):
        if v.id not in version_cache:
            version_cache[v.id] = (version_items(db, v.id), version_days(db, v.id))
        return version_cache[v.id]

    since = local_date_of(patient.created_at, patient.timezone) or today
    days = []
    for i in range(7):
        d = start + timedelta(days=i)
        version = draft if draft is not None else (effective_version(db, plan.id, d) if plan else None)
        items_out: list[dict] = []
        focus, note = "Descanso", None
        cardio = None
        if version is not None:
            items, pdays = version_data(version)
            pday = pdays.get(d.weekday())
            if pday is not None:
                focus, note = pday.focus, pday.note
            for it in [x for x in items if x.weekday == d.weekday()]:
                v = variants.get(it.variant_id)
                if v is None:
                    continue
                prog = {
                    "sets_done": sets_by_day.get((d, v.id), 0),
                    "minutes_done": round(minutes_by_day.get((d, v.id), 0.0), 1),
                }
                view = item_view(ctx, it, v, prog)
                items_out.append(view)
                if v.category == "cardio" and cardio is None:
                    cardio = {
                        "variant_id": v.id,
                        "name": v.name,
                        "done_min": prog["minutes_done"],
                        "target_min": (it.duration_min_s or 0) / 60 or None,
                        "target_max": (it.duration_max_s or 0) / 60 or None,
                        "warmup_min": (it.warmup_s or 0) / 60 or None,
                    }
        counts = {"green": 0, "yellow": 0, "red": 0, "hold": 0}
        for it in items_out:
            counts[it["decision"]["state"]] = counts.get(it["decision"]["state"], 0) + 1
        day_sessions = sessions_by_day.get(d, [])
        statuses = status_by_day.get(d, [])
        if not items_out and not day_sessions:
            status = "rest"
        elif day_sessions:
            if any(s.status == "open" for s in day_sessions):
                status = "in_progress"
            elif all(s.status == "finished" for s in day_sessions) and statuses and all(
                st in ("done", "blocked", "skipped") for st in statuses
            ) and any(st == "done" for st in statuses):
                status = "done"
            else:
                status = "partial"
        elif d < today:
            # Dias anteriores à criação da conta não contam como falta.
            status = "missed" if d >= since else "planned"
        elif d == today:
            status = "today"
        else:
            status = "planned"
        days.append(
            {
                "date": d,
                "weekday": d.weekday(),
                "is_today": d == today,
                "is_past": d < today,
                "focus": focus,
                "note": note,
                "plan_version": version.number if version else None,
                "items": items_out,
                "counts": counts,
                "status": status,
                "sessions": [session_brief(s) for s in day_sessions],
                "cardio": cardio,
            }
        )

    return {
        "today": today,
        "timezone": patient.timezone,
        "start": start,
        "end": end,
        "draft_preview": draft is not None,
        "hold": hold_dict(ctx.hold),
        "suspended": suspended_list(ctx, variants),
        "feedback_pending": feedback_pending(db, ctx, variants),
        "checked_in_today": ctx.checked_in_today,
        "region_status": ctx.region_status,
        "open_session": open_session_brief(db, patient.id, today),
        "days": days,
    }


def open_session_brief(db: Session, patient_id: str, today: date) -> dict | None:
    s = db.scalar(
        select(WorkoutSession).where(
            WorkoutSession.patient_id == patient_id,
            WorkoutSession.local_date == today,
            WorkoutSession.status == "open",
        )
    )
    return session_brief(s) if s else None


def feedback_pending(db: Session, ctx: PatientContext, variants: dict[str, ExerciseVariant]) -> list[dict]:
    """Treinos de força dos últimos 2 dias ainda sem retorno do dia seguinte."""
    today = ctx.today
    out = []
    sessions = db.scalars(
        select(WorkoutSession).where(
            WorkoutSession.patient_id == ctx.patient.id,
            WorkoutSession.local_date >= today - timedelta(days=2),
            WorkoutSession.local_date < today,
            WorkoutSession.status.in_(("finished", "interrupted")),
        )
    ).all()
    for s in sessions:
        has_feedback = db.scalar(
            select(CheckIn.id).where(CheckIn.session_id == s.id, CheckIn.moment == "next_day")
        )
        if has_feedback:
            continue
        variant_ids = {
            vid
            for vid in db.scalars(select(SetLog.variant_id).where(SetLog.session_id == s.id)).all()
        }
        if not any(variants.get(v) and variants[v].category != "cardio" for v in variant_ids):
            continue
        out.append(
            {
                "session_id": s.id,
                "date": s.local_date,
                "label": f"Como você acordou depois do treino de {weekday_plain(s.local_date)}?",
            }
        )
    return out


def set_dict(st: SetLog) -> dict:
    return {
        "id": st.id,
        "event_uuid": st.event_uuid,
        "item_id": st.session_item_id,
        "variant_id": st.variant_id,
        "set_index": st.set_index,
        "side": st.side,
        "reps": st.reps,
        "load_kg": to_float(st.load_kg),
        "duration_s": st.duration_s,
        "hold_s": st.hold_s,
        "effort": st.effort,
        "note": st.note,
        "exceeded_limit": st.exceeded_limit,
        "after_block": st.after_block,
        "created_at": st.created_at,
    }


def day_minutes_elsewhere(db: Session, s: WorkoutSession) -> dict[str, float]:
    """Minutos com duração por variante feitos em outras sessões do mesmo dia: a meta de cardio é diária."""
    out: dict[str, float] = defaultdict(float)
    q = select(SetLog).where(
        SetLog.patient_id == s.patient_id,
        SetLog.local_date == s.local_date,
        SetLog.session_id != s.id,
        SetLog.duration_s.is_not(None),
    )
    for st in db.scalars(q).all():
        out[st.variant_id] += (st.duration_s or 0) / 60
    return out


def session_view(db: Session, ctx: PatientContext, s: WorkoutSession) -> dict:
    variants = variants_map(db, ctx.patient.id)
    elsewhere = day_minutes_elsewhere(db, s)
    items = list(
        db.scalars(select(SessionItem).where(SessionItem.session_id == s.id).order_by(SessionItem.position)).all()
    )
    sets = list(db.scalars(select(SetLog).where(SetLog.session_id == s.id).order_by(SetLog.created_at)).all())
    sets_by_item: dict[str, list[SetLog]] = defaultdict(list)
    for st in sets:
        sets_by_item[st.session_item_id].append(st)
    plan_items = {
        p.id: p
        for p in db.scalars(
            select(PlanItem).where(PlanItem.id.in_([i.plan_item_id for i in items if i.plan_item_id]))
        ).all()
    }
    gym = db.get(Gym, s.gym_id) if s.gym_id else None

    out_items = []
    reps_total = 0
    volume = 0.0
    cardio_min = 0.0
    for it in items:
        v = variants.get(it.variant_id)
        if v is None:
            continue
        now_decision = decide(ctx, v, plan_items.get(it.plan_item_id)).as_dict()
        item_sets = sets_by_item.get(it.id, [])
        for st in item_sets:
            if st.reps:
                reps_total += st.reps
                if st.load_kg is not None:
                    volume += float(st.load_kg) * st.reps
            if st.duration_s and v.category == "cardio":
                cardio_min += st.duration_s / 60
        out_items.append(
            {
                "id": it.id,
                "plan_item_id": it.plan_item_id,
                "position": it.position,
                "variant": variant_brief(v),
                "target": it.target or {},
                "status": it.status,
                "decision_at_start": it.decision or {},
                "decision": now_decision,
                "started_at": it.started_at,
                "finished_at": it.finished_at,
                "stop_reason": it.stop_reason,
                "stop_note": it.stop_note,
                "added": it.added,
                "sets": [set_dict(st) for st in item_sets],
                "day_other_min": round(elsewhere.get(it.variant_id, 0.0), 1) if v.category == "cardio" else 0,
            }
        )
    end = s.finished_at or utcnow()
    feedback = db.scalar(
        select(CheckIn).where(CheckIn.session_id == s.id, CheckIn.moment == "next_day").order_by(CheckIn.created_at.desc())
    )
    return {
        "id": s.id,
        "local_date": s.local_date,
        "timezone": s.timezone,
        "status": s.status,
        "started_at": s.started_at,
        "finished_at": s.finished_at,
        "interrupt_reason": s.interrupt_reason,
        "note": s.note,
        "gym": {"id": gym.id, "name": gym.name} if gym else None,
        "plan_version_id": s.plan_version_id,
        "items": out_items,
        "hold": hold_dict(ctx.hold),
        "feedback": checkin_dict(feedback) if feedback else None,
        "totals": {
            "sets": len(sets),
            "reps": reps_total,
            "volume_kg": round(volume, 1),
            "cardio_min": round(cardio_min, 1),
            "duration_s": int((end - s.started_at).total_seconds()),
            "items_done": sum(1 for i in items if i.status == "done"),
            "items_partial": sum(1 for i in items if i.status == "partial"),
        },
    }


def checkin_dict(c: CheckIn) -> dict:
    return {
        "id": c.id,
        "local_date": c.local_date,
        "moment": c.moment,
        "session_id": c.session_id,
        "regions": c.regions or {},
        "red_flags": c.red_flags or [],
        "red_flags_none": c.red_flags_none,
        "note": c.note,
        "created_at": c.created_at,
    }
