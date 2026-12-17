from __future__ import annotations

import re
import secrets
from datetime import date, timedelta
from decimal import Decimal
from typing import Literal

from fastapi.encoders import jsonable_encoder
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..catalog import REGION_LABELS
from ..clock import local_today, monday_of, utcnow, weekday_plain
from ..db import get_db
from ..decision import (
    RED_FLAGS,
    URGENT_INSTRUCTION,
    WORSE_INSTRUCTION,
    PatientContext,
    decide,
    restriction_matches,
    restriction_source_label,
)
from ..errors import api_error, not_found
from ..models import (
    CheckIn,
    ExerciseVariant,
    Gym,
    GymEquipment,
    GymVisit,
    Media,
    PlanItem,
    ReferenceLink,
    Review,
    SafetyHold,
    SessionItem,
    SetLog,
    SuggestionDecision,
    User,
    WorkoutSession,
)
from ..plans import copy_version, dose_dict, effective_version, get_plan, latest_published, to_float, version_items
from ..security import Access, audit, get_access
from ..suggestions import compute_suggestions
from ..views import (
    build_week,
    checkin_dict,
    day_minutes_elsewhere,
    hold_dict,
    session_view,
    set_dict,
    suspended_list,
    variant_brief,
    variant_full,
    variants_map,
)

router = APIRouter(prefix="/api/p/{pid}", tags=["training"])


def make_ctx(db: Session, access: Access) -> PatientContext:
    return PatientContext(db, access, local_today(access.patient.timezone))


# ---------------------------------------------------------------- semana e dia


@router.get("/week")
def get_week(
    start: date | None = None,
    preview: str | None = None,
    access: Access = Depends(get_access),
    db: Session = Depends(get_db),
):
    access.need("training_read")
    ctx = make_ctx(db, access)
    draft = None
    if preview == "draft":
        from ..plans import draft_for

        plan = get_plan(db, access.patient.id)
        draft = draft_for(db, plan.id, access.actor.id) if plan else None
    return build_week(db, ctx, monday_of(start or ctx.today), draft)


@router.get("/days/{d}")
def get_day(d: date, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    ctx = make_ctx(db, access)
    week = build_week(db, ctx, monday_of(d))
    day = next(x for x in week["days"] if x["date"] == d)
    return {"today": week["today"], "day": day, "hold": week["hold"], "suspended": week["suspended"]}


# ---------------------------------------------------------------- exercícios


def clearance_brief(c) -> dict | None:
    if c is None:
        return None
    from ..decision import clearance_source_label

    return {
        "id": c.id,
        "status": c.status,
        "conditions": c.conditions,
        "max_sets": c.max_sets,
        "max_reps": c.max_reps,
        "max_load_kg": to_float(c.max_load_kg),
        "max_duration_min": (c.max_duration_s // 60) if c.max_duration_s else None,
        "load_note": c.load_note,
        "range_note": c.range_note,
        "valid_from": c.valid_from,
        "valid_until": c.valid_until,
        "source": c.source,
        "source_label": clearance_source_label(c),
        "author_name": c.author_name,
        "created_at": c.created_at,
    }


@router.get("/library")
def library(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    ctx = make_ctx(db, access)
    variants = variants_map(db, access.patient.id)
    plan = get_plan(db, access.patient.id)
    version = effective_version(db, plan.id, ctx.today) if plan else None
    in_plan = {i.variant_id for i in version_items(db, version.id)} if version else set()
    out = []
    for v in sorted(variants.values(), key=lambda x: x.name):
        if v.active is False and v.id not in in_plan:
            continue
        d = decide(ctx, v)
        out.append({**variant_brief(v), "in_plan": v.id in in_plan, "decision": {"state": d.state, "label": d.label, "reason_code": d.reason_code, "limit": d.limit, "requires_ack": d.requires_ack, "sources": d.sources}})
    return out


@router.get("/variants/{vid}")
def variant_detail(vid: str, on: date | None = None, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    ctx = make_ctx(db, access)
    pid = access.patient.id
    variants = variants_map(db, pid)
    v = variants.get(vid)
    if v is None:
        raise not_found("Exercício não encontrado.")
    on = on or ctx.today
    plan = get_plan(db, pid)
    version = effective_version(db, plan.id, on) if plan else None
    from .workouts import scheduled_version
    version = scheduled_version(db, pid, on, version)
    items = [i for i in version_items(db, version.id) if i.variant_id == vid] if version else []
    item = next((i for i in items if i.weekday == on.weekday()), items[0] if items else None)
    decision = decide(ctx, v, item)

    restrictions = [
        {"id": r.id, "label": r.label, "reason": r.reason, "source_label": restriction_source_label(r)}
        for r in ctx.restrictions
        if restriction_matches(r, v)
    ]
    gyms = {g.id: g for g in db.scalars(select(Gym).where(Gym.patient_id == pid)).all()}
    equipment = [
        {
            "id": e.id,
            "gym_id": e.gym_id,
            "gym_name": gyms[e.gym_id].name if e.gym_id in gyms else "Qualquer academia",
            "availability": e.availability,
            "model": e.model,
            "settings": e.settings or [],
            "notes": e.notes,
            "updated_at": e.updated_at,
        }
        for e in db.scalars(select(GymEquipment).where(GymEquipment.patient_id == pid, GymEquipment.variant_id == vid)).all()
    ]
    photos = [
        {"id": mm.id, "gym_id": mm.gym_id, "created_at": mm.created_at}
        for mm in db.scalars(
            select(Media).where(Media.owner_id == pid, Media.variant_id == vid).order_by(Media.created_at.desc())
        ).all()
    ]
    links = [
        {"id": lk.id, "url": lk.url, "title": lk.title}
        for lk in db.scalars(select(ReferenceLink).where(ReferenceLink.patient_id == pid, ReferenceLink.variant_id == vid)).all()
    ]
    # Histórico do mesmo exercício (mesma variante), com a academia de cada sessão.
    rows = db.execute(
        select(SessionItem, WorkoutSession)
        .join(WorkoutSession, WorkoutSession.id == SessionItem.session_id)
        .where(WorkoutSession.patient_id == pid, SessionItem.variant_id == vid)
        .order_by(WorkoutSession.local_date.desc(), WorkoutSession.started_at.desc())
        .limit(12)
    ).all()
    history = []
    for si, s in rows:
        sets = db.scalars(select(SetLog).where(SetLog.session_item_id == si.id).order_by(SetLog.created_at)).all()
        if not sets:
            continue
        history.append(
            {
                "session_id": s.id,
                "date": s.local_date,
                "status": si.status,
                "gym_id": s.gym_id,
                "gym_name": gyms[s.gym_id].name if s.gym_id in gyms else None,
                "sets": [set_dict(st) for st in sets],
            }
        )
    alternatives = []
    seen_alt: set[str] = set()
    for alt_id in list(v.swaps or []) + list(v.alternatives or []):
        alt = variants.get(alt_id)
        if alt is None or alt_id in seen_alt or (alt.active is False and alt.owner_id is None):
            continue
        seen_alt.add(alt_id)
        d = decide(ctx, alt)
        alternatives.append({**variant_brief(alt), "decision": d.as_dict()})
    plan_days = [{"weekday": i.weekday, "dose": dose_dict(i, v), "item_id": i.id, "optional": i.optional} for i in items]
    return {
        "variant": variant_full(v),
        "decision": decision.as_dict(),
        "item": {"id": item.id, "dose": dose_dict(item, v), "weekday": item.weekday, "notes": item.notes} if item else None,
        "plan_days": plan_days,
        "clearance": clearance_brief(ctx.clearances.get(vid)),
        "restrictions": restrictions,
        "equipment": equipment,
        "current_gym_id": access.patient.current_gym_id,
        "photos": photos,
        "links": links,
        "history": history,
        "alternatives": alternatives,
        "evidence": _evidence_for(db, v),
        "suggestions": compute_suggestions(db, ctx, vid),
        "hold": hold_dict(ctx.hold),
    }


def _evidence_for(db: Session, v: ExerciseVariant) -> list[dict]:
    if not v.sources:
        return []
    from ..semaforo import evidence_brief, evidence_map

    ev = evidence_map(db)
    return [evidence_brief(ev[x]) for x in v.sources if x in ev]


class CustomVariantIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    alias: str | None = Field(None, max_length=120)
    group: str = Field("", max_length=160)
    equipment: str = Field("", max_length=160)
    category: Literal["cardio", "strength", "isometric", "control"] = "strength"
    dose_kind: Literal["reps", "duration", "hold"] = "reps"
    muscles: list[str] = []
    regions: list[str] = []
    setup: list[str] = []
    execution: list[str] = []
    figure: str | None = Field(None, max_length=64)


@router.post("/variants")
def create_custom_variant(body: CustomVariantIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("edit_plan")
    slug = re.sub(r"[^a-z0-9]+", "-", body.name.lower()).strip("-")[:40] or "exercicio"
    vid = f"custom-{slug}-{secrets.token_hex(3)}"
    v = ExerciseVariant(
        id=vid,
        owner_id=access.patient.id,
        name=body.name.strip(),
        alias=body.alias,
        group_label=body.group,
        muscles=body.muscles,
        equipment=body.equipment,
        category=body.category,
        dose_kind=body.dose_kind,
        regions=[r for r in body.regions if r in REGION_LABELS],
        activities=[],
        setup=[s for s in body.setup if s.strip()],
        execution=[s for s in body.execution if s.strip()],
        figure=body.figure or "generic",
    )
    db.add(v)
    audit(db, access.actor, "variant_created", patient_id=access.patient.id, ref_type="variant", ref_id=vid)
    db.commit()
    return variant_full(v)


# ---------------------------------------------------------------- sessões


def _own_session(db: Session, access: Access, sid: str) -> WorkoutSession:
    s = db.get(WorkoutSession, sid)
    if s is None or s.patient_id != access.patient.id:
        raise not_found("Sessão não encontrada.")
    return s


def _own_item(db: Session, s: WorkoutSession, iid: str) -> SessionItem:
    it = db.get(SessionItem, iid)
    if it is None or it.session_id != s.id:
        raise not_found("Exercício não encontrado nesta sessão.")
    return it


class SessionCreateIn(BaseModel):
    client_key: str = Field(min_length=8, max_length=64)
    gym_id: str | None = None
    via: Literal["app", "wellhub", "mensalidade", "avulso"] | None = None
    location: Literal["academia", "casa"] | None = None
    short: bool = False  # "Tenho pouco tempo": só os itens ★ e a bicicleta


def capped_target(item: PlanItem, variant: ExerciseVariant, program: dict | None, day_mode: str) -> dict:
    """Dose do dia com os tetos da semana do programa e do modo do dia."""
    t = {**dose_dict(item, variant), "optional": item.optional}
    sets_cap = (program or {}).get("sets_max")
    effort_cap = (program or {}).get("effort_max")
    bike_cap = (program or {}).get("bike_min")
    if day_mode == "leve":
        sets_cap = min(sets_cap or 2, 2)
        effort_cap = min(effort_cap or 5, 5)
        bike_cap = 20
    if variant.dose_kind == "duration":
        if bike_cap and t.get("duration_max_s") and t["duration_max_s"] > bike_cap * 60:
            t["duration_max_s"] = bike_cap * 60
            t["duration_min_s"] = min(t.get("duration_min_s") or bike_cap * 60, bike_cap * 60)
    elif sets_cap and t.get("sets_max") and t["sets_max"] > sets_cap:
        t["sets_max"] = sets_cap
        t["sets_min"] = min(t.get("sets_min") or sets_cap, sets_cap)
    if effort_cap:
        t["effort_max"] = min(t.get("effort_max") or effort_cap, effort_cap)
    if t != {**dose_dict(item, variant), "optional": item.optional}:
        from ..plans import _minutes, _range

        if variant.dose_kind == "duration":
            t["text"] = (_range(_minutes(t.get("duration_min_s")), _minutes(t.get("duration_max_s")), " min") or "") + (f" · {_minutes(item.warmup_s)} min antes" if item.warmup_s else "")
        else:
            sets = _range(t.get("sets_min"), t.get("sets_max"))
            rest = t["text"].split(" × ", 1)[1] if " × " in t["text"] else t["text"]
            t["text"] = f"{sets} × {rest}" if sets else t["text"]
        t["capped"] = True
    return t


@router.post("/sessions")
def create_session(body: SessionCreateIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need_self()
    patient: User = access.patient
    pid = patient.id
    today = local_today(patient.timezone)
    existing = db.scalar(select(WorkoutSession).where(WorkoutSession.patient_id == pid, WorkoutSession.client_key == body.client_key))
    if existing is not None:
        return session_view(db, make_ctx(db, access), existing)
    open_s = db.scalar(
        select(WorkoutSession).where(
            WorkoutSession.patient_id == pid, WorkoutSession.local_date == today, WorkoutSession.status == "open"
        )
    )
    if open_s is not None:
        return session_view(db, make_ctx(db, access), open_s)

    gym = None
    if body.gym_id:
        gym = db.get(Gym, body.gym_id)
        if gym is None or gym.patient_id != pid:
            raise not_found("Academia não encontrada.")
        if patient.current_gym_id != gym.id:
            patient.current_gym_id = gym.id
            db.flush()

    ctx = make_ctx(db, access)
    if ctx.hold is not None:
        raise api_error(409, "SAFETY_HOLD", "Há uma pausa por sintomas ativa. Siga a orientação de atendimento.", hold=hold_dict(ctx.hold))
    if not ctx.checked_in_today:
        raise api_error(409, "CHECKIN_REQUIRED", "Conte como você está hoje antes de começar.")
    plan = get_plan(db, pid)
    version = effective_version(db, plan.id, today) if plan else None
    from .workouts import scheduled_version
    version = scheduled_version(db, pid, today, version)
    if version is None:
        raise api_error(409, "NO_PLAN", "Sua ficha ainda não está disponível.")
    variants = variants_map(db, pid)
    from ..models import DayOverride
    from ..plan_rules import program_week
    from ..views import home_items

    ovr = db.scalar(select(DayOverride).where(DayOverride.patient_id == pid, DayOverride.local_date == today))
    if ctx.day_mode == "parar":
        raise api_error(409, "DIA_PARAR", "Sem treino hoje. Fale com o fisio ou o médico.")
    location = body.location or ("casa" if ovr is not None and ovr.kind == "home" else "academia")
    src_wd = today.weekday()
    if ovr is not None and ovr.kind == "swap_in" and ovr.source_weekday is not None:
        src_wd = ovr.source_weekday
    if location == "casa":
        _, items = home_items(db, ctx, variants, today.weekday())
    else:
        if ovr is not None and ovr.kind in ("moved", "skipped"):
            raise api_error(409, "DIA_AJUSTADO", "Este dia foi marcado como movido ou não feito. Desfaça o ajuste para treinar.")
        items = [i for i in version_items(db, version.id) if i.weekday == src_wd and i.variant_id in variants]
    if body.short:
        items = [i for i in items if i.essential or variants[i.variant_id].dose_kind == "duration"]
    decisions = {i.id: decide(ctx, variants[i.variant_id], i) for i in items}
    program = program_week(version.program, today)
    if not any(d.can_start for d in decisions.values()):
        raise api_error(
            409,
            "NO_PRACTICABLE_ITEM",
            "Nenhum exercício de hoje pode ser iniciado agora. Veja os motivos na ficha.",
            decisions=[{"variant_id": i.variant_id, **decisions[i.id].as_dict()} for i in items],
        )
    s = WorkoutSession(
        patient_id=pid,
        plan_version_id=version.id,
        local_date=today,
        timezone=patient.timezone,
        client_key=body.client_key,
        gym_id=gym.id if gym and location == "academia" else None,
        location=location,
        short=body.short,
        source_weekday=src_wd if src_wd != today.weekday() else None,
    )
    db.add(s)
    db.flush()
    for pos, it in enumerate(items):
        dec = decisions[it.id]
        db.add(
            SessionItem(
                session_id=s.id,
                plan_item_id=it.id if location == "academia" else None,
                item_key=it.item_key,
                variant_id=it.variant_id,
                position=pos,
                target=capped_target(it, variants[it.variant_id], program, ctx.day_mode),
                status="pending" if dec.can_start else "blocked",
                decision=dec.as_dict(),
            )
        )
    if gym is not None and location == "academia":
        already = db.scalar(
            select(GymVisit.id).where(GymVisit.patient_id == pid, GymVisit.gym_id == gym.id, GymVisit.local_date == today)
        )
        if not already:
            db.add(GymVisit(patient_id=pid, gym_id=gym.id, local_date=today, via=body.via or ("wellhub" if gym.wellhub and (patient.wellhub or {}).get("enabled") else "app"), session_id=s.id))
    audit(db, access.actor, "session_started", patient_id=pid, ref_type="session", ref_id=s.id)
    db.commit()
    return session_view(db, make_ctx(db, access), s)


@router.get("/sessions")
def list_sessions(
    frm: date | None = Query(None, alias="from"),
    to: date | None = None,
    limit: int = Query(60, ge=1, le=200),
    access: Access = Depends(get_access),
    db: Session = Depends(get_db),
):
    access.need("training_read")
    pid = access.patient.id
    q = select(WorkoutSession).where(WorkoutSession.patient_id == pid)
    if frm:
        q = q.where(WorkoutSession.local_date >= frm)
    if to:
        q = q.where(WorkoutSession.local_date <= to)
    sessions = list(db.scalars(q.order_by(WorkoutSession.local_date.desc(), WorkoutSession.started_at.desc()).limit(limit)).all())
    ids = [s.id for s in sessions]
    if not ids:
        return []
    variants = variants_map(db, pid)
    items = db.scalars(select(SessionItem).where(SessionItem.session_id.in_(ids)).order_by(SessionItem.position)).all()
    sets = db.scalars(select(SetLog).where(SetLog.session_id.in_(ids))).all()
    feedback = {
        c.session_id: c
        for c in db.scalars(select(CheckIn).where(CheckIn.session_id.in_(ids), CheckIn.moment == "next_day")).all()
    }
    gyms = {g.id: g.name for g in db.scalars(select(Gym).where(Gym.patient_id == pid)).all()}
    by_session_items: dict[str, list] = {}
    for it in items:
        by_session_items.setdefault(it.session_id, []).append(it)
    by_item_sets: dict[str, list] = {}
    for st in sets:
        by_item_sets.setdefault(st.session_item_id, []).append(st)
    today = local_today(access.patient.timezone)
    out = []
    for s in sessions:
        s_items = by_session_items.get(s.id, [])
        total_sets = 0
        volume = 0.0
        cardio = 0.0
        item_out = []
        strength = False
        for it in s_items:
            v = variants.get(it.variant_id)
            its = by_item_sets.get(it.id, [])
            total_sets += len(its)
            for st in its:
                if st.reps and st.load_kg is not None:
                    volume += float(st.load_kg) * st.reps
                if st.duration_s and v and v.category == "cardio":
                    cardio += st.duration_s / 60
            if its and v and v.category != "cardio":
                strength = True
            item_out.append({"name": v.name if v else it.variant_id, "variant_id": it.variant_id, "status": it.status, "sets": len(its)})
        fb = feedback.get(s.id)
        if fb is not None:
            worse = any((r or {}).get("status") == "pior" for r in (fb.regions or {}).values())
            fb_state = {"state": "answered", "worse": worse, "regions": fb.regions}
        elif strength and s.status != "open":
            fb_state = {"state": "missing" if s.local_date < today else "not_yet", "worse": False}
        else:
            fb_state = {"state": "not_needed", "worse": False}
        end = s.finished_at or utcnow()
        out.append(
            {
                "id": s.id,
                "local_date": s.local_date,
                "status": s.status,
                "started_at": s.started_at,
                "finished_at": s.finished_at,
                "duration_s": int((end - s.started_at).total_seconds()),
                "interrupt_reason": s.interrupt_reason,
                "note": s.note,
                "gym_name": gyms.get(s.gym_id) if s.gym_id else None,
                "items": item_out,
                "totals": {"sets": total_sets, "volume_kg": round(volume, 1), "cardio_min": round(cardio, 1)},
                "feedback": fb_state,
            }
        )
    return out


@router.get("/sessions/{sid}")
def get_session(sid: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    return session_view(db, make_ctx(db, access), _own_session(db, access, sid))


@router.delete("/sessions/{sid}")
def delete_session(sid: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need_self()
    s = _own_session(db, access, sid)
    for st in db.scalars(select(SetLog).where(SetLog.session_id == s.id)).all():
        db.delete(st)
    for it in db.scalars(select(SessionItem).where(SessionItem.session_id == s.id)).all():
        db.delete(it)
    for v in db.scalars(select(GymVisit).where(GymVisit.session_id == s.id)).all():
        v.session_id = None
    db.flush()
    db.delete(s)
    audit(db, access.actor, "session_deleted", patient_id=access.patient.id, ref_type="session", ref_id=sid)
    db.commit()
    return {"ok": True}


class StartIn(BaseModel):
    ack_limit: bool = False


@router.post("/sessions/{sid}/items/{iid}/start")
def start_item(sid: str, iid: str, body: StartIn | None = None, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need_self()
    s = _own_session(db, access, sid)
    it = _own_item(db, s, iid)
    if s.status != "open":
        raise api_error(409, "SESSION_CLOSED", "Esta sessão já foi encerrada.")
    ctx = make_ctx(db, access)
    variants = variants_map(db, access.patient.id)
    v = variants[it.variant_id]
    plan_item = db.get(PlanItem, it.plan_item_id) if it.plan_item_id else None
    dec = decide(ctx, v, plan_item)
    if not dec.can_start:
        if it.status in ("pending", "active"):
            it.status = "blocked"
            it.decision = dec.as_dict()
            db.commit()
        raise api_error(409, "ITEM_NOT_STARTABLE", dec.label, decision=dec.as_dict())
    acked = bool(body and body.ack_limit) or bool(plan_item and plan_item.limit_ack) or bool((it.decision or {}).get("acked"))
    if dec.requires_ack and not acked:
        raise api_error(409, "AMARELO_PRECISA_CIENCIA", f"Fazer com precaução. {dec.limit or ''}".strip(), decision=dec.as_dict())
    if dec.requires_ack:
        it.decision = {**dec.as_dict(), "acked": True}
    for other in db.scalars(select(SessionItem).where(SessionItem.session_id == s.id, SessionItem.status == "active")).all():
        if other.id != it.id:
            other.status = "pending"
    if it.status in ("pending", "blocked", "active"):
        it.status = "active"
    it.started_at = it.started_at or utcnow()
    db.commit()
    return session_view(db, make_ctx(db, access), s)


class AddItemIn(BaseModel):
    variant_id: str
    replaces_item_id: str | None = None
    reason: str | None = Field(None, max_length=200)
    scope: Literal["today", "always"] = "today"  # "Só hoje" ou "Sempre"


def swap_in_plan(db: Session, access: Access, plan_item_id: str, variant: ExerciseVariant) -> int | None:
    """Troca "Sempre": publica uma versão nova da ficha com o exercício trocado."""
    if not access.can()["edit_plan"]:
        raise api_error(403, "SEM_PERMISSAO_FICHA", "A troca permanente é feita por quem edita a sua ficha.")
    old_item = db.get(PlanItem, plan_item_id)
    plan = get_plan(db, access.patient.id)
    latest = latest_published(db, plan.id) if plan else None
    if old_item is None or latest is None:
        return None
    today = local_today(access.patient.timezone)
    v = copy_version(
        db, latest, plan, number=latest.number + 1, status="published", author=access.actor, author_name=access.actor_label,
        source="self" if access.is_self else "professional", base_number=latest.number, effective_from=today,
        note=f"Troca durante o treino: {variant.name}.",
    )
    for it in version_items(db, v.id):
        if it.item_key == old_item.item_key:
            it.variant_id = variant.id
            it.limit_ack = False
    db.flush()
    audit(db, access.actor, "plan_swap_always", patient_id=access.patient.id, ref_type="plan_version", ref_id=v.id, number=v.number)
    return v.number


@router.post("/sessions/{sid}/items")
def add_item(sid: str, body: AddItemIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need_self()
    s = _own_session(db, access, sid)
    if s.status != "open":
        raise api_error(409, "SESSION_CLOSED", "Esta sessão já foi encerrada.")
    ctx = make_ctx(db, access)
    variants = variants_map(db, access.patient.id)
    v = variants.get(body.variant_id)
    if v is None:
        raise not_found("Exercício não encontrado.")
    dec = decide(ctx, v)
    if not dec.can_start:
        raise api_error(409, "ITEM_NOT_STARTABLE", "Só variantes liberadas para você podem ser iniciadas.", decision=dec.as_dict())
    items = list(db.scalars(select(SessionItem).where(SessionItem.session_id == s.id).order_by(SessionItem.position)).all())
    target = {"kind": v.dose_kind, "text": "Conforme a liberação", "optional": False}
    position = (items[-1].position + 1) if items else 0
    replaced = None
    if body.replaces_item_id:
        replaced = next((i for i in items if i.id == body.replaces_item_id), None)
        if replaced is None:
            raise not_found()
        target = {**(replaced.target or {}), "kind": v.dose_kind}
        replaced.status = "skipped"
        replaced.stop_reason = "substituido"
        replaced.stop_note = body.reason or f"Substituído por {v.name}"
        position = replaced.position
        for i in items:
            if i.position > replaced.position:
                i.position += 1
        position = replaced.position + 1
        if body.scope == "always" and replaced.plan_item_id:
            swap_in_plan(db, access, replaced.plan_item_id, v)
    db.add(
        SessionItem(
            session_id=s.id, variant_id=v.id, position=position, target=target, status="pending",
            decision=dec.as_dict(), added=True, replaces_item_id=replaced.id if replaced else None,
        )
    )
    db.commit()
    return session_view(db, make_ctx(db, access), s)


class SetIn(BaseModel):
    event_uuid: str = Field(min_length=8, max_length=64)
    item_id: str
    set_index: int = Field(ge=1, le=50)
    side: Literal["both", "left", "right"] | None = None
    reps: int | None = Field(None, ge=0, le=500)
    load_kg: Decimal | None = Field(None, ge=0, le=1000, decimal_places=2)
    duration_s: int | None = Field(None, ge=0, le=6 * 3600)
    hold_s: int | None = Field(None, ge=0, le=600)
    effort: int | None = Field(None, ge=1, le=10)
    note: str | None = Field(None, max_length=500)


def _same_set(st: SetLog, body: SetIn) -> bool:
    return (
        st.session_item_id == body.item_id
        and st.set_index == body.set_index
        and (st.side or None) == (body.side or None)
        and st.reps == body.reps
        and to_float(st.load_kg) == (float(body.load_kg) if body.load_kg is not None else None)
        and st.duration_s == body.duration_s
        and st.hold_s == body.hold_s
    )


@router.post("/sessions/{sid}/sets")
def log_set(sid: str, body: SetIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need_self()
    s = _own_session(db, access, sid)
    existing = db.scalar(select(SetLog).where(SetLog.event_uuid == body.event_uuid))
    if existing is not None:
        if existing.patient_id != access.patient.id or existing.session_id != s.id or not _same_set(existing, body):
            raise api_error(409, "IDEMPOTENCY_CONFLICT", "Este registro já existe com outros valores.")
        return {
            "set": set_dict(existing),
            "replayed": True,
            "continuation_blocked": False,
            "session": session_view(db, make_ctx(db, access), s),
        }
    it = _own_item(db, s, body.item_id)
    ctx = make_ctx(db, access)
    variants = variants_map(db, access.patient.id)
    v = variants[it.variant_id]
    plan_item = db.get(PlanItem, it.plan_item_id) if it.plan_item_id else None
    dec = decide(ctx, v, plan_item)
    blocked = not dec.can_start
    c = ctx.clearances.get(v.id)
    exceeded = bool(
        c is not None and c.max_load_kg is not None and body.load_kg is not None and body.load_kg > c.max_load_kg
    )
    st = SetLog(
        session_id=s.id,
        session_item_id=it.id,
        patient_id=access.patient.id,
        variant_id=v.id,
        set_index=body.set_index,
        side=body.side,
        reps=body.reps,
        load_kg=body.load_kg,
        duration_s=body.duration_s,
        hold_s=body.hold_s,
        effort=body.effort,
        note=body.note,
        event_uuid=body.event_uuid,
        local_date=s.local_date,
        exceeded_limit=exceeded,
        after_block=blocked or s.status != "open",
    )
    db.add(st)
    if blocked:
        it.status = "blocked"
        it.decision = dec.as_dict()
    elif it.status in ("pending", "active", "blocked"):
        # "blocked" volta a "active" quando a decisão de agora permite (ex.: liberação
        # registrada com o treino já aberto).
        it.status = "active"
        it.started_at = it.started_at or utcnow()
    if exceeded:
        has = db.scalar(
            select(Review.id).where(
                Review.patient_id == access.patient.id, Review.variant_id == v.id, Review.kind == "dose_above", Review.status == "open"
            )
        )
        if not has:
            db.add(
                Review(
                    patient_id=access.patient.id, kind="dose_above", variant_id=v.id, session_id=s.id,
                    message=f"Carga registrada ({float(body.load_kg):g} kg) acima do limite liberado ({float(c.max_load_kg):g} kg) em {v.name}.",
                    created_by_id=access.actor.id,
                )
            )
    db.commit()
    return {
        "set": set_dict(st),
        "replayed": False,
        "continuation_blocked": blocked,
        "decision": dec.as_dict(),
        "session": session_view(db, make_ctx(db, access), s),
    }


@router.delete("/sessions/{sid}/sets/{set_id}")
def delete_set(sid: str, set_id: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need_self()
    s = _own_session(db, access, sid)
    st = db.get(SetLog, set_id)
    if st is None or st.session_id != s.id:
        raise not_found()
    db.delete(st)
    db.commit()
    return session_view(db, make_ctx(db, access), s)


class FinishItemIn(BaseModel):
    status: Literal["done", "partial", "skipped"]
    reason: str | None = Field(None, max_length=40)
    note: str | None = Field(None, max_length=500)


@router.post("/sessions/{sid}/items/{iid}/finish")
def finish_item(sid: str, iid: str, body: FinishItemIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need_self()
    s = _own_session(db, access, sid)
    it = _own_item(db, s, iid)
    status = body.status
    if it.status == "blocked" and status == "done":
        status = "partial"
    it.status = status
    it.finished_at = utcnow()
    it.stop_reason = body.reason
    it.stop_note = body.note
    db.commit()
    return session_view(db, make_ctx(db, access), s)


class RegionIn(BaseModel):
    status: Literal["habitual", "pior", "novo", "melhor", "igual"] | None = None
    pain: int | None = Field(None, ge=0, le=10)


def _clean_regions(regions: dict[str, RegionIn]) -> dict:
    return {k: v.model_dump() for k, v in regions.items() if k in REGION_LABELS}


def create_hold(db: Session, patient: User, flags: list[str], checkin: CheckIn | None, session: WorkoutSession | None) -> SafetyHold:
    hold = db.scalar(select(SafetyHold).where(SafetyHold.patient_id == patient.id, SafetyHold.status == "active"))
    if hold is not None:
        hold.reason_codes = sorted(set(hold.reason_codes or []) | set(flags))
    else:
        hold = SafetyHold(
            patient_id=patient.id,
            reason_codes=sorted(set(flags)),
            instruction=URGENT_INSTRUCTION,
            checkin_id=checkin.id if checkin else None,
            session_id=session.id if session else None,
        )
        db.add(hold)
    # Interrompe sessões abertas, preservando o que já foi registrado.
    for open_s in db.scalars(select(WorkoutSession).where(WorkoutSession.patient_id == patient.id, WorkoutSession.status == "open")).all():
        open_s.status = "interrupted"
        open_s.interrupt_reason = "sintomas_alerta"
        open_s.finished_at = utcnow()
        for it in db.scalars(select(SessionItem).where(SessionItem.session_id == open_s.id)).all():
            if it.status not in ("pending", "active"):
                continue
            # O que já foi feito continua valendo: exercício começado com séries fica "parcial".
            has_sets = it.status == "active" and db.scalar(select(SetLog.id).where(SetLog.session_item_id == it.id).limit(1)) is not None
            it.status = "partial" if has_sets else "blocked"
            it.stop_reason = it.stop_reason or "sintomas_alerta"
            if has_sets:
                it.finished_at = it.finished_at or utcnow()
    db.flush()
    return hold


class SymptomIn(BaseModel):
    client_uuid: str = Field(min_length=8, max_length=64)
    item_id: str | None = None
    regions: dict[str, RegionIn] = {}
    red_flags: list[str] = []
    red_flags_none: bool = False
    note: str | None = Field(None, max_length=1000)
    leg_symptoms: Literal["nao", "igual", "novo", "pior"] | None = None


@router.post("/sessions/{sid}/symptoms")
def session_symptoms(sid: str, body: SymptomIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need_self()
    s = _own_session(db, access, sid)
    flags = [f for f in body.red_flags if f in RED_FLAGS]
    dup = db.scalar(select(CheckIn).where(CheckIn.client_uuid == body.client_uuid))
    if dup is None:
        ck = CheckIn(
            patient_id=access.patient.id, local_date=s.local_date, moment="during_session", session_id=s.id,
            regions=_clean_regions(body.regions), red_flags=flags, red_flags_none=body.red_flags_none and not flags,
            note=body.note, client_uuid=body.client_uuid, leg_symptoms=body.leg_symptoms,
        )
        db.add(ck)
        db.flush()
        if flags:
            create_hold(db, access.patient, flags, ck, s)
            audit(db, access.actor, "safety_hold_created", patient_id=access.patient.id, ref_type="checkin", ref_id=ck.id)
        elif body.item_id:
            it = _own_item(db, s, body.item_id)
            v = db.get(ExerciseVariant, it.variant_id)
            it.status = "partial"
            it.stop_reason = "dor"
            it.stop_note = body.note
            it.finished_at = utcnow()
            db.add(
                Review(
                    patient_id=access.patient.id, kind="pain_during", variant_id=it.variant_id, session_id=s.id,
                    message=f"Piora durante {v.name if v else 'o exercício'} em {s.local_date.strftime('%d/%m')}.",
                    created_by_id=access.actor.id,
                )
            )
        db.commit()
    ctx = make_ctx(db, access)
    return {
        "hold": hold_dict(ctx.hold),
        "message": URGENT_INSTRUCTION if ctx.hold else WORSE_INSTRUCTION,
        "session": session_view(db, ctx, s),
    }


class FinishSessionIn(BaseModel):
    status: Literal["finished", "interrupted"] = "finished"
    reason: str | None = Field(None, max_length=60)
    note: str | None = Field(None, max_length=1000)


@router.post("/sessions/{sid}/finish")
def finish_session(sid: str, body: FinishSessionIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need_self()
    s = _own_session(db, access, sid)
    if s.status == "open":
        variants = variants_map(db, access.patient.id)
        s.status = body.status
        s.finished_at = utcnow()
        s.note = body.note
        if body.status == "interrupted":
            s.interrupt_reason = body.reason or "encerrado_pelo_aluno"
        elsewhere = day_minutes_elsewhere(db, s)
        for it in db.scalars(select(SessionItem).where(SessionItem.session_id == s.id)).all():
            sets = db.scalars(select(SetLog).where(SetLog.session_item_id == it.id)).all()
            v = variants.get(it.variant_id)
            if v is not None and v.category == "cardio" and it.status in ("pending", "active"):
                # A meta de cardio é do dia: soma o que já foi feito em outra sessão de hoje.
                seconds = sum((st.duration_s or 0) for st in sets) + elsewhere.get(it.variant_id, 0.0) * 60
                target_s = (it.target or {}).get("duration_min_s") or 0
                if sets:
                    it.status = "done" if seconds >= target_s else "partial"
                    it.finished_at = it.finished_at or utcnow()
            elif it.status == "active":
                it.status = "partial" if sets else "pending"
            if it.status == "pending" and (it.target or {}).get("optional"):
                it.status = "skipped"
                it.stop_reason = "opcional"
        audit(db, access.actor, "session_finished", patient_id=access.patient.id, ref_type="session", ref_id=s.id, status=body.status)
        db.commit()
    return session_view(db, make_ctx(db, access), s)


# ---------------------------------------------------------------- check-ins


class CheckInIn(BaseModel):
    client_uuid: str = Field(min_length=8, max_length=64)
    moment: Literal["pre_session", "next_day", "anytime"]
    session_id: str | None = None
    regions: dict[str, RegionIn] = {}
    red_flags: list[str] = []
    red_flags_none: bool = False
    note: str | None = Field(None, max_length=1000)
    leg_symptoms: Literal["nao", "igual", "novo", "pior"] | None = None


@router.post("/checkins")
def create_checkin(body: CheckInIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need_self()
    pid = access.patient.id
    flags = [f for f in body.red_flags if f in RED_FLAGS]
    effects: list[str] = []
    ck = db.scalar(select(CheckIn).where(CheckIn.client_uuid == body.client_uuid))
    if ck is not None and ck.patient_id != pid:
        raise api_error(409, "IDEMPOTENCY_CONFLICT", "Registro duplicado.")
    if ck is None:
        if not flags and not body.red_flags_none:
            raise api_error(422, "RED_FLAGS_REQUIRED", "Responda se algum sinal de alerta apareceu.")
        today = local_today(access.patient.timezone)
        session = None
        if body.moment == "next_day":
            if not body.session_id:
                raise api_error(422, "SESSION_REQUIRED", "Indique o treino a que este retorno se refere.")
            session = _own_session(db, access, body.session_id)
        ck = CheckIn(
            patient_id=pid, local_date=today, moment=body.moment, session_id=session.id if session else None,
            regions=_clean_regions(body.regions), red_flags=flags, red_flags_none=body.red_flags_none and not flags,
            note=body.note, client_uuid=body.client_uuid, leg_symptoms=body.leg_symptoms,
        )
        db.add(ck)
        db.flush()
        if flags:
            create_hold(db, access.patient, flags, ck, None)
            audit(db, access.actor, "safety_hold_created", patient_id=pid, ref_type="checkin", ref_id=ck.id)
            effects.append("safety_hold")
        statuses = {(r or {}).get("status") for r in (ck.regions or {}).values()}
        if body.moment == "next_day" and "pior" in statuses and session is not None:
            db.add(
                Review(
                    patient_id=pid, kind="next_day_worse", session_id=session.id,
                    message=f"Piora no dia seguinte ao treino de {weekday_plain(session.local_date)} ({session.local_date.strftime('%d/%m')}).",
                    created_by_id=access.actor.id,
                )
            )
            effects.append("progression_suspended")
        if body.moment in ("pre_session", "anytime") and statuses & {"pior", "novo"}:
            effects.append("symptoms_yellow")
        db.commit()
    ctx = make_ctx(db, access)
    from ..views import DAY_MODE_TEXT

    return {
        "day_mode": ctx.day_mode,
        "day_mode_text": DAY_MODE_TEXT.get(ctx.day_mode),
        "checkin": checkin_dict(ck),
        "hold": hold_dict(ctx.hold),
        "effects": effects,
        "message": URGENT_INSTRUCTION if ctx.hold else (WORSE_INSTRUCTION if "symptoms_yellow" in effects else None),
    }


@router.get("/checkins")
def list_checkins(
    frm: date | None = Query(None, alias="from"),
    to: date | None = None,
    access: Access = Depends(get_access),
    db: Session = Depends(get_db),
):
    if not (access.can()["view_training"] or access.can()["view_health"]):
        raise not_found()
    q = select(CheckIn).where(CheckIn.patient_id == access.patient.id)
    if frm:
        q = q.where(CheckIn.local_date >= frm)
    if to:
        q = q.where(CheckIn.local_date <= to)
    return [checkin_dict(c) for c in db.scalars(q.order_by(CheckIn.created_at.desc()).limit(400)).all()]


# ---------------------------------------------------------------- pausas e revisões


@router.get("/holds")
def list_holds(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    if not (access.can()["view_training"] or access.can()["view_health"]):
        raise not_found()
    rows = db.scalars(
        select(SafetyHold).where(SafetyHold.patient_id == access.patient.id).order_by(SafetyHold.created_at.desc()).limit(50)
    ).all()
    return [{**hold_dict(h), "reasons": [RED_FLAGS.get(c, c) for c in (h.reason_codes or [])]} for h in rows]


class ReleaseHoldIn(BaseModel):
    evaluator_name: str = Field(min_length=2, max_length=120)
    evaluated_on: date
    decision_note: str = Field(min_length=3, max_length=2000)
    confirm: bool = False


@router.post("/holds/{hid}/release")
def release_hold(hid: str, body: ReleaseHoldIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("release_hold")
    if not body.confirm:
        raise api_error(422, "CONFIRM_REQUIRED", "Confirme que a reavaliação foi feita.")
    h = db.get(SafetyHold, hid)
    if h is None or h.patient_id != access.patient.id:
        raise not_found()
    if h.status != "active":
        return hold_dict(h)
    today = local_today(access.patient.timezone)
    if body.evaluated_on > today:
        raise api_error(422, "INVALID_DATE", "A data da reavaliação não pode estar no futuro.")
    h.status = "released"
    h.released_at = utcnow()
    h.released_by_id = access.actor.id
    h.released_by_name = access.actor_label
    h.evaluator_name = body.evaluator_name
    h.evaluated_on = body.evaluated_on
    h.release_note = body.decision_note
    audit(db, access.actor, "safety_hold_released", patient_id=access.patient.id, ref_type="hold", ref_id=h.id)
    db.commit()
    return hold_dict(h)


def review_dict(rv: Review, variants: dict) -> dict:
    v = variants.get(rv.variant_id) if rv.variant_id else None
    return {
        "id": rv.id,
        "kind": rv.kind,
        "variant": variant_brief(v) if v else None,
        "session_id": rv.session_id,
        "message": rv.message,
        "payload": rv.payload or {},
        "status": rv.status,
        "created_at": rv.created_at,
        "resolved_at": rv.resolved_at,
        "resolved_by_name": rv.resolved_by_name,
        "resolution": rv.resolution,
    }


@router.get("/reviews")
def list_reviews(status: str | None = None, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    if not (access.can()["view_training"] or access.can()["view_health"]):
        raise not_found()
    q = select(Review).where(Review.patient_id == access.patient.id)
    if status:
        q = q.where(Review.status == status)
    variants = variants_map(db, access.patient.id)
    return [review_dict(r, variants) for r in db.scalars(q.order_by(Review.created_at.desc()).limit(200)).all()]


class ReviewIn(BaseModel):
    kind: Literal["clearance_request", "equipment", "other"] = "clearance_request"
    variant_id: str | None = None
    message: str = Field(min_length=3, max_length=2000)


@router.post("/reviews")
def request_review(body: ReviewIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("request_review")
    if body.variant_id and body.variant_id not in variants_map(db, access.patient.id):
        raise not_found("Exercício não encontrado.")
    rv = Review(patient_id=access.patient.id, kind=body.kind, variant_id=body.variant_id, message=body.message, created_by_id=access.actor.id)
    db.add(rv)
    db.commit()
    return review_dict(rv, variants_map(db, access.patient.id))


class ResolveIn(BaseModel):
    resolution: str = Field(min_length=3, max_length=2000)
    status: Literal["resolved", "declined"] = "resolved"


@router.post("/reviews/{rid}/resolve")
def resolve_review(rid: str, body: ResolveIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("resolve_review")
    rv = db.get(Review, rid)
    if rv is None or rv.patient_id != access.patient.id:
        raise not_found()
    rv.status = body.status
    rv.resolution = body.resolution
    rv.resolved_at = utcnow()
    rv.resolved_by_id = access.actor.id
    rv.resolved_by_name = access.actor_label
    audit(db, access.actor, "review_resolved", patient_id=access.patient.id, ref_type="review", ref_id=rv.id)
    db.commit()
    return review_dict(rv, variants_map(db, access.patient.id))


# ---------------------------------------------------------------- sugestões


@router.get("/suggestions")
def list_suggestions(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    return compute_suggestions(db, make_ctx(db, access))


class SuggestionDecideIn(BaseModel):
    key: str = Field(min_length=10, max_length=200)
    decision: Literal["accept", "decline"]
    reason: str | None = Field(None, max_length=1000)


@router.post("/suggestions/decide")
def decide_suggestion(body: SuggestionDecideIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need("training_read")
    ctx = make_ctx(db, access)
    sug = next((x for x in compute_suggestions(db, ctx) if x["key"] == body.key), None)
    if sug is None:
        raise not_found("Sugestão não encontrada ou já decidida.")
    pid = access.patient.id
    if body.decision == "decline":
        db.add(SuggestionDecision(patient_id=pid, key=body.key, decision="declined", reason=body.reason, decided_by_id=access.actor.id))
        db.commit()
        return {"status": "declined"}
    if access.can()["edit_plan"] and not (access.is_self and access.accompanied):
        plan = get_plan(db, pid)
        base = latest_published(db, plan.id)
        today = local_today(access.patient.timezone)
        new = copy_version(
            db, base, plan, number=base.number + 1, status="published", author=access.actor,
            author_name=access.actor_label, source="self" if access.is_self else "professional",
            note=f"Progressão aceita: {sug['variant_name']} {sug['from_text']} → {sug['to_text']}.",
            effective_from=today, base_number=base.number,
        )
        for it in version_items(db, new.id):
            if it.item_key == sug["item_key"]:
                it.sets_min = it.sets_max = sug["to"]["sets"]
                it.reps_min = it.reps_max = sug["to"]["reps"]
        db.add(SuggestionDecision(patient_id=pid, key=body.key, decision="accepted", reason=body.reason, decided_by_id=access.actor.id))
        audit(db, access.actor, "plan_published", patient_id=pid, ref_type="plan_version", ref_id=new.id, number=new.number)
        db.commit()
        return {"status": "accepted", "plan_version": new.number}
    db.add(
        Review(
            patient_id=pid, kind="progression", variant_id=sug["variant_id"], message=sug["message"], payload=jsonable_encoder(sug),
            created_by_id=access.actor.id,
        )
    )
    db.add(SuggestionDecision(patient_id=pid, key=body.key, decision="requested", reason=body.reason, decided_by_id=access.actor.id))
    db.commit()
    return {"status": "requested"}
