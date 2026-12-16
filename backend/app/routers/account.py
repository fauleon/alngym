from __future__ import annotations

import re
import secrets

from fastapi import APIRouter, Depends, Response
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from ..catalog import REGION_LABELS
from ..clock import utcnow, valid_timezone
from ..db import get_db
from ..errors import api_error, not_found
from ..security import (
    Access,
    AuthContext,
    active_user,
    admin_user,
    audit,
    auth_context,
    clear_cookie,
    get_access,
    hash_password,
    verify_password,
)
from .auth import user_dict

router = APIRouter(prefix="/api", tags=["account"])

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class ProfileIn(BaseModel):
    display_name: str | None = Field(None, min_length=1, max_length=120)
    email: str | None = Field(None, max_length=255)
    timezone: str | None = Field(None, max_length=64)
    regions: list[str] | None = None
    goals: str | None = Field(None, max_length=2000)
    prefs: dict | None = None
    onboarded: bool | None = None


@router.patch("/account/profile")
def update_profile(body: ProfileIn, user: m.User = Depends(active_user), db: Session = Depends(get_db)):
    data = body.model_dump(exclude_unset=True)
    if "display_name" in data and data["display_name"]:
        user.display_name = data["display_name"].strip()
    if "email" in data:
        email = (data["email"] or "").strip().lower() or None
        if email and not EMAIL_RE.match(email):
            raise api_error(422, "INVALID_EMAIL", "E-mail inválido.")
        if email and db.scalar(select(m.User.id).where(m.User.email == email, m.User.id != user.id)):
            raise api_error(409, "EMAIL_IN_USE", "Este e-mail já está em uso.")
        user.email = email
    if "timezone" in data and data["timezone"]:
        if not valid_timezone(data["timezone"]):
            raise api_error(422, "INVALID_TIMEZONE", "Fuso horário inválido.")
        user.timezone = data["timezone"]
    if "regions" in data and data["regions"] is not None:
        user.regions = [r for r in data["regions"] if r in REGION_LABELS]
    if "goals" in data:
        user.goals = data["goals"]
    if "prefs" in data and data["prefs"] is not None:
        allowed = {"rest_sound", "haptics", "load_step", "theme", "wake_lock", "default_rest_s"}
        prefs = dict(user.prefs or {})
        prefs.update({k: v for k, v in data["prefs"].items() if k in allowed})
        user.prefs = prefs
    if data.get("onboarded"):
        user.onboarded = True
    db.commit()
    return {"user": user_dict(db, user)}


@router.get("/account/sessions")
def list_sessions(ctx: AuthContext = Depends(auth_context), db: Session = Depends(get_db)):
    now = utcnow()
    rows = db.scalars(
        select(m.AuthSession)
        .where(m.AuthSession.user_id == ctx.user.id, m.AuthSession.revoked_at.is_(None), m.AuthSession.expires_at > now)
        .order_by(m.AuthSession.last_seen_at.desc())
    ).all()
    return [
        {
            "id": s.id[:12],
            "device_label": s.device_label,
            "created_at": s.created_at,
            "last_seen_at": s.last_seen_at,
            "current": s.id == ctx.session.id,
        }
        for s in rows
    ]


@router.delete("/account/sessions/{short_id}")
def revoke_session(short_id: str, response: Response, ctx: AuthContext = Depends(auth_context), db: Session = Depends(get_db)):
    rows = db.scalars(select(m.AuthSession).where(m.AuthSession.user_id == ctx.user.id, m.AuthSession.revoked_at.is_(None))).all()
    target = next((s for s in rows if s.id.startswith(short_id) and len(short_id) >= 8), None)
    if target is None:
        raise not_found("Sessão não encontrada.")
    target.revoked_at = utcnow()
    audit(db, ctx.user, "session_revoked")
    db.commit()
    if target.id == ctx.session.id:
        clear_cookie(response)
    return {"ok": True, "current": target.id == ctx.session.id}


@router.post("/account/sessions/revoke-all")
def revoke_all(response: Response, ctx: AuthContext = Depends(auth_context), db: Session = Depends(get_db)):
    now = utcnow()
    for s in db.scalars(select(m.AuthSession).where(m.AuthSession.user_id == ctx.user.id, m.AuthSession.revoked_at.is_(None))).all():
        s.revoked_at = now
    audit(db, ctx.user, "sessions_revoked_all")
    db.commit()
    clear_cookie(response)
    return {"ok": True}


EXPORT_MODELS = [
    ("plans", m.Plan, "patient_id"),
    ("clearances", m.Clearance, "patient_id"),
    ("restrictions", m.Restriction, "patient_id"),
    ("safety_holds", m.SafetyHold, "patient_id"),
    ("reviews", m.Review, "patient_id"),
    ("checkins", m.CheckIn, "patient_id"),
    ("sessions", m.WorkoutSession, "patient_id"),
    ("sets", m.SetLog, "patient_id"),
    ("gyms", m.Gym, "patient_id"),
    ("gym_equipment", m.GymEquipment, "patient_id"),
    ("gym_visits", m.GymVisit, "patient_id"),
    ("reference_links", m.ReferenceLink, "patient_id"),
    ("meal_entries", m.MealEntry, "patient_id"),
    ("water_logs", m.WaterLog, "patient_id"),
    ("nutrition_targets", m.NutritionTarget, "patient_id"),
    ("meal_plans", m.MealPlan, "patient_id"),
    ("meal_checks", m.MealCheck, "patient_id"),
    ("body_metrics", m.BodyMetric, "patient_id"),
    ("function_activities", m.FunctionActivity, "patient_id"),
    ("function_ratings", m.FunctionRating, "patient_id"),
    ("care_professionals", m.CareProfessional, "patient_id"),
    ("appointments", m.Appointment, "patient_id"),
    ("care_links", m.CareLink, "patient_id"),
]


def _row(obj) -> dict:
    return {c.name: getattr(obj, c.name) for c in obj.__table__.columns if c.name not in ("data", "password_hash", "token_hash")}


@router.get("/account/export")
def export_data(user: m.User = Depends(active_user), db: Session = Depends(get_db)):
    if user.role != "athlete":
        payload = {"account": {k: v for k, v in user_dict(db, user).items()}}
    else:
        payload: dict = {"account": user_dict(db, user), "exported_at": utcnow()}
        for name, model, col in EXPORT_MODELS:
            payload[name] = [_row(r) for r in db.scalars(select(model).where(getattr(model, col) == user.id)).all()]
        plan_ids = [p["id"] for p in payload["plans"]]
        versions = db.scalars(select(m.PlanVersion).where(m.PlanVersion.plan_id.in_(plan_ids))).all() if plan_ids else []
        payload["plan_versions"] = [_row(v) for v in versions]
        vids = [v.id for v in versions]
        payload["plan_days"] = [_row(d) for d in db.scalars(select(m.PlanDay).where(m.PlanDay.version_id.in_(vids))).all()] if vids else []
        payload["plan_items"] = [_row(i) for i in db.scalars(select(m.PlanItem).where(m.PlanItem.version_id.in_(vids))).all()] if vids else []
        sids = [s["id"] for s in payload["sessions"]]
        payload["session_items"] = [_row(i) for i in db.scalars(select(m.SessionItem).where(m.SessionItem.session_id.in_(sids))).all()] if sids else []
        payload["custom_foods"] = [_row(f) for f in db.scalars(select(m.Food).where(m.Food.owner_id == user.id)).all()]
    audit(db, user, "data_exported", patient_id=user.id)
    db.commit()
    return JSONResponse(
        jsonable_encoder(payload),
        headers={"Content-Disposition": 'attachment; filename="alngym-meus-dados.json"', "Cache-Control": "no-store"},
    )


class DeleteIn(BaseModel):
    password: str
    confirm: str


@router.post("/account/delete")
def delete_account(body: DeleteIn, response: Response, user: m.User = Depends(active_user), db: Session = Depends(get_db)):
    if body.confirm.strip().upper() != "EXCLUIR":
        raise api_error(422, "CONFIRM_REQUIRED", "Digite EXCLUIR para confirmar.")
    if not verify_password(user.password_hash, body.password):
        raise api_error(400, "WRONG_PASSWORD", "A senha não confere.")
    uid = user.id
    # Remove dados dependentes explicitamente (independe de cascata do banco).
    sids = list(db.scalars(select(m.WorkoutSession.id).where(m.WorkoutSession.patient_id == uid)).all())
    if sids:
        for model in (m.SetLog, m.SessionItem):
            for row in db.scalars(select(model).where(model.session_id.in_(sids))).all():
                db.delete(row)
    for _name, model, col in reversed(EXPORT_MODELS):
        if model is m.Plan:
            continue
        for row in db.scalars(select(model).where(getattr(model, col) == uid)).all():
            db.delete(row)
    for plan in db.scalars(select(m.Plan).where(m.Plan.patient_id == uid)).all():
        vids = list(db.scalars(select(m.PlanVersion.id).where(m.PlanVersion.plan_id == plan.id)).all())
        for model in (m.PlanItem, m.PlanDay):
            for row in db.scalars(select(model).where(model.version_id.in_(vids))).all():
                db.delete(row)
        for row in db.scalars(select(m.PlanVersion).where(m.PlanVersion.plan_id == plan.id)).all():
            db.delete(row)
        db.delete(plan)
    for model in (m.Media, m.Food):
        col = m.Media.owner_id if model is m.Media else m.Food.owner_id
        for row in db.scalars(select(model).where(col == uid)).all():
            db.delete(row)
    for model, col in ((m.CareLink, m.CareLink.professional_user_id), (m.Invite, m.Invite.patient_id),
                       (m.RecoveryCode, m.RecoveryCode.user_id), (m.AuthSession, m.AuthSession.user_id)):
        for row in db.scalars(select(model).where(col == uid)).all():
            db.delete(row)
    db.flush()
    db.delete(user)
    db.commit()
    clear_cookie(response)
    return {"ok": True}


# ---------------------------------------------------------------- acesso ao paciente


@router.get("/p/{pid}/access")
def access_info(access: Access = Depends(get_access)):
    p = access.patient
    return {
        "patient": {"id": p.id, "display_name": p.display_name, "username": p.username, "regions": p.regions or [], "timezone": p.timezone},
        "actor": {"id": access.actor.id, "display_name": access.actor.display_name, "specialty": access.actor.specialty, "role": access.actor.role},
        "is_self": access.is_self,
        "scopes": sorted(access.scopes),
        "accompanied": access.accompanied,
        "can": access.can(),
    }


# ---------------------------------------------------------------- administração (sem acesso clínico)


@router.get("/admin/users")
def admin_list(user: m.User = Depends(admin_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(m.User).order_by(m.User.created_at)).all()
    return [
        {
            "id": u.id, "username": u.username, "display_name": u.display_name, "role": u.role,
            "specialty": u.specialty, "active": u.active, "is_admin": u.is_admin,
            "must_change_password": u.must_change_password, "created_at": u.created_at,
        }
        for u in rows
    ]


@router.post("/admin/users/{uid}/reset-password")
def admin_reset(uid: str, user: m.User = Depends(admin_user), db: Session = Depends(get_db)):
    target = db.get(m.User, uid)
    if target is None:
        raise not_found()
    temp = "Tmp-" + secrets.token_urlsafe(9)
    target.password_hash = hash_password(temp)
    target.must_change_password = True
    target.failed_logins = 0
    target.locked_until = None
    for s in db.scalars(select(m.AuthSession).where(m.AuthSession.user_id == uid, m.AuthSession.revoked_at.is_(None))).all():
        s.revoked_at = utcnow()
    audit(db, user, "admin_password_reset", ref_type="user", ref_id=uid)
    db.commit()
    return {"temporary_password": temp}


@router.post("/admin/users/{uid}/toggle-active")
def admin_toggle(uid: str, user: m.User = Depends(admin_user), db: Session = Depends(get_db)):
    target = db.get(m.User, uid)
    if target is None or target.id == user.id:
        raise not_found()
    target.active = not target.active
    if not target.active:
        for s in db.scalars(select(m.AuthSession).where(m.AuthSession.user_id == uid, m.AuthSession.revoked_at.is_(None))).all():
            s.revoked_at = utcnow()
    audit(db, user, "admin_toggle_active", ref_type="user", ref_id=uid, active=target.active)
    db.commit()
    return {"active": target.active}
