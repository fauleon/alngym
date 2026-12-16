"""Sugestão de progressão (doc 07): duas sessões do mesmo exercício no topo da faixa,
bem toleradas e com retorno do dia seguinte, geram sugestão de +1 série no mesmo
peso. Nunca altera a dose publicada sozinha; decisões ficam registradas para não
recriar a mesma sugestão."""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from .decision import PatientContext
from .models import CheckIn, Review, SessionItem, SetLog, SuggestionDecision, WorkoutSession
from .plans import effective_version, get_plan, to_float, version_items
from .views import variants_map


def compute_suggestions(db: Session, ctx: PatientContext, variant_id: str | None = None) -> list[dict]:
    pid = ctx.patient.id
    plan = get_plan(db, pid)
    if plan is None:
        return []
    version = effective_version(db, plan.id, ctx.today)
    if version is None:
        return []
    variants = variants_map(db, pid)
    decided = set(db.scalars(select(SuggestionDecision.key).where(SuggestionDecision.patient_id == pid)).all())
    seen: set[str] = set()
    out: list[dict] = []
    for item in version_items(db, version.id):
        v = variants.get(item.variant_id)
        if v is None or v.dose_kind != "reps" or item.hold_s:
            continue
        if variant_id and item.variant_id != variant_id:
            continue
        if not item.sets_max or not item.reps_max or not item.reps_min or item.sets_max >= 3:
            continue
        if item.item_key in seen:
            continue
        seen.add(item.item_key)
        rows = db.execute(
            select(SessionItem, WorkoutSession)
            .join(WorkoutSession, WorkoutSession.id == SessionItem.session_id)
            .where(
                WorkoutSession.patient_id == pid,
                WorkoutSession.status == "finished",
                SessionItem.variant_id == item.variant_id,
            )
            .order_by(WorkoutSession.local_date.desc(), WorkoutSession.started_at.desc())
            .limit(2)
        ).all()
        if len(rows) < 2:
            continue
        required = item.sets_max * (2 if item.per_side else 1)
        ok = True
        loads: set = set()
        basis = []
        for si, sess in rows:
            sets = db.scalars(
                select(SetLog).where(SetLog.session_item_id == si.id, SetLog.after_block.is_(False))
            ).all()
            full = [st for st in sets if (st.reps or 0) >= item.reps_max]
            if len(full) < required:
                ok = False
                break
            loads |= {to_float(st.load_kg) for st in full}
            feedback = db.scalar(
                select(CheckIn).where(CheckIn.session_id == sess.id, CheckIn.moment == "next_day")
            )
            if feedback is None or any((r or {}).get("status") == "pior" for r in (feedback.regions or {}).values()):
                ok = False
                break
            if feedback.red_flags:
                ok = False
                break
            open_review = db.scalar(
                select(Review.id).where(Review.session_id == sess.id, Review.status == "open")
            )
            if open_review:
                ok = False
                break
            basis.append(sess)
        if not ok or len(loads) > 1:
            continue
        new_sets = item.sets_max + 1
        key = f"{item.item_key}:{item.sets_max}x{item.reps_max}>{new_sets}x{item.reps_min}:{basis[0].id[:8]}:{basis[1].id[:8]}"
        if key in decided:
            continue
        load = next(iter(loads)) if loads else None
        out.append(
            {
                "key": key,
                "variant_id": item.variant_id,
                "variant_name": v.name,
                "item_key": item.item_key,
                "from_text": f"{item.sets_max} × {item.reps_max}",
                "to_text": f"{new_sets} × {item.reps_min}",
                "to": {"sets": new_sets, "reps": item.reps_min},
                "load_kg": load,
                "basis_dates": [b.local_date for b in basis],
                "message": (
                    f"Duas sessões em {item.sets_max} × {item.reps_max}, bem toleradas e com retorno no dia seguinte. "
                    f"Sugestão para revisar: {new_sets} × {item.reps_min}"
                    + (f" com {load:g} kg" if load else " no mesmo peso")
                    + "."
                ),
            }
        )
    return out
