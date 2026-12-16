from __future__ import annotations

import hashlib
import re
import secrets
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..catalog import INTERRUPT_REASON_LABELS
from ..clock import local_today, utcnow, weekday_plain, zone
from ..config import settings
from ..db import get_db
from ..decision import RED_FLAGS
from ..errors import api_error, not_found
from ..models import (
    Appointment,
    AuthSession,
    CareLink,
    CareProfessional,
    CheckIn,
    Invite,
    Review,
    SafetyHold,
    SessionItem,
    User,
    WorkoutSession,
)
from ..security import (
    ALL_SCOPES,
    COOKIE_NAME,
    SPECIALTY_LABEL,
    SPECIALTY_SCOPES,
    Access,
    active_user,
    audit,
    client_ip,
    create_session,
    get_access,
    hash_password,
    limiter,
    password_problems,
    token_hash,
)
from ..views import variants_map
from .auth import user_dict

router = APIRouter(prefix="/api", tags=["care"])

SPECIALTIES = list(SPECIALTY_LABEL.keys())
USERNAME_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{2,40}$")


def pro_dict(p: CareProfessional, link: CareLink | None = None) -> dict:
    return {
        "id": p.id,
        "name": p.name,
        "specialty": p.specialty,
        "specialty_label": SPECIALTY_LABEL.get(p.specialty, p.specialty),
        "registry": p.council_id,
        "phone": p.phone,
        "whatsapp": p.whatsapp,
        "email": p.email,
        "clinic": p.clinic,
        "address": p.address,
        "tele_url": p.tele_url,
        "notes": p.notes,
        "linked": link is not None,
        "link_id": link.id if link else None,
        "link_scopes": link.scopes if link else [],
        "created_at": p.created_at,
    }


def appt_dict(a: Appointment, pros: dict) -> dict:
    p = pros.get(a.professional_id)
    return {
        "id": a.id,
        "professional": {"id": p.id, "name": p.name, "specialty": p.specialty, "specialty_label": SPECIALTY_LABEL.get(p.specialty, p.specialty)} if p else None,
        "starts_at": a.starts_at,
        "duration_min": a.duration_min,
        "mode": a.mode,
        "location": a.location,
        "url": a.url,
        "reason": a.reason,
        "prep": a.prep or [],
        "questions": a.questions,
        "status": a.status,
        "outcome": a.outcome,
        "created_at": a.created_at,
    }


@router.get("/p/{pid}/team")
def team(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    pid = access.patient.id
    links = db.scalars(select(CareLink).where(CareLink.patient_id == pid, CareLink.status == "active")).all()
    link_by_pro = {lk.care_professional_id: lk for lk in links if lk.care_professional_id}
    users = {u.id: u for u in db.scalars(select(User).where(User.id.in_([lk.professional_user_id for lk in links]))).all()} if links else {}
    if access.is_self:
        pros = db.scalars(select(CareProfessional).where(CareProfessional.patient_id == pid, CareProfessional.archived.is_(False)).order_by(CareProfessional.name)).all()
        invites = db.scalars(select(Invite).where(Invite.patient_id == pid, Invite.used_at.is_(None), Invite.revoked_at.is_(None), Invite.expires_at > utcnow())).all()
    else:
        pros, invites = [], []
    return {
        "professionals": [pro_dict(p, link_by_pro.get(p.id)) for p in pros],
        "access": [
            {
                "link_id": lk.id,
                "name": users[lk.professional_user_id].display_name if lk.professional_user_id in users else "?",
                "username": users[lk.professional_user_id].username if lk.professional_user_id in users else None,
                "specialty_label": SPECIALTY_LABEL.get(users[lk.professional_user_id].specialty or "outro", "") if lk.professional_user_id in users else "",
                "scopes": lk.scopes,
                "since": lk.created_at,
            }
            for lk in links
        ],
        "invites": [
            {"id": i.id, "recipient_name": i.recipient_name, "specialty": i.specialty, "expires_at": i.expires_at, "scopes": i.scopes}
            for i in invites
        ],
        "accompanied": access.accompanied,
        # Rótulos ficam em minúsculas para o meio de frases; na lista de escolha, inicial maiúscula.
        "specialties": [{"id": k, "label": v[:1].upper() + v[1:]} for k, v in SPECIALTY_LABEL.items()],
        "default_scopes": SPECIALTY_SCOPES,
    }


class ProIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    specialty: str
    registry: str | None = Field(None, max_length=60)
    phone: str | None = Field(None, max_length=40)
    whatsapp: bool = True
    email: str | None = Field(None, max_length=255)
    clinic: str | None = Field(None, max_length=160)
    address: str | None = Field(None, max_length=255)
    tele_url: str | None = Field(None, max_length=500)
    notes: str | None = Field(None, max_length=2000)


@router.post("/p/{pid}/professionals")
def add_pro(body: ProIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("manage_team")
    if body.specialty not in SPECIALTIES:
        raise api_error(422, "INVALID_SPECIALTY", "Especialidade inválida.")
    if body.tele_url and not body.tele_url.lower().startswith("https://"):
        raise api_error(422, "INVALID_URL", "O link de teleconsulta precisa começar com https://")
    data = body.model_dump()
    data["council_id"] = data.pop("registry")
    p = CareProfessional(patient_id=access.patient.id, **data)
    db.add(p)
    db.commit()
    return pro_dict(p)


class ProPatch(BaseModel):
    name: str | None = Field(None, min_length=2, max_length=120)
    specialty: str | None = None
    registry: str | None = Field(None, max_length=60)
    phone: str | None = Field(None, max_length=40)
    whatsapp: bool | None = None
    email: str | None = Field(None, max_length=255)
    clinic: str | None = Field(None, max_length=160)
    address: str | None = Field(None, max_length=255)
    tele_url: str | None = Field(None, max_length=500)
    notes: str | None = Field(None, max_length=2000)


@router.patch("/p/{pid}/professionals/{proid}")
def update_pro(proid: str, body: ProPatch, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("manage_team")
    p = db.get(CareProfessional, proid)
    if p is None or p.patient_id != access.patient.id:
        raise not_found()
    data = body.model_dump(exclude_unset=True)
    if "specialty" in data and data["specialty"] not in SPECIALTIES:
        raise api_error(422, "INVALID_SPECIALTY", "Especialidade inválida.")
    if data.get("tele_url") and not data["tele_url"].lower().startswith("https://"):
        raise api_error(422, "INVALID_URL", "O link de teleconsulta precisa começar com https://")
    if "registry" in data:
        data["council_id"] = data.pop("registry")
    for k, v in data.items():
        setattr(p, k, v)
    db.commit()
    return pro_dict(p)


@router.delete("/p/{pid}/professionals/{proid}")
def archive_pro(proid: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("manage_team")
    p = db.get(CareProfessional, proid)
    if p is None or p.patient_id != access.patient.id:
        raise not_found()
    p.archived = True
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------- consultas


@router.get("/p/{pid}/appointments")
def list_appointments(scope: Literal["upcoming", "past", "all"] = "all", access: Access = Depends(get_access), db: Session = Depends(get_db)):
    c = access.can()
    if not (c["view_health"] or c["view_nutrition"] or c["view_training"]):
        raise not_found()
    pid = access.patient.id
    q = select(Appointment).where(Appointment.patient_id == pid)
    now = utcnow()
    if scope == "upcoming":
        q = q.where(Appointment.starts_at >= now - timedelta(hours=2)).order_by(Appointment.starts_at)
    elif scope == "past":
        q = q.where(Appointment.starts_at < now).order_by(Appointment.starts_at.desc())
    else:
        q = q.order_by(Appointment.starts_at.desc())
    pros = {p.id: p for p in db.scalars(select(CareProfessional).where(CareProfessional.patient_id == pid)).all()}
    return [appt_dict(a, pros) for a in db.scalars(q.limit(200)).all()]


class ApptIn(BaseModel):
    professional_id: str | None = None
    starts_at: datetime
    duration_min: int = Field(60, ge=5, le=480)
    mode: Literal["presencial", "online"] = "presencial"
    location: str | None = Field(None, max_length=255)
    url: str | None = Field(None, max_length=500)
    reason: str | None = Field(None, max_length=2000)
    prep: list[str] = []
    questions: str | None = Field(None, max_length=4000)


class ApptPatch(BaseModel):
    professional_id: str | None = None
    starts_at: datetime | None = None
    duration_min: int | None = Field(None, ge=5, le=480)
    mode: Literal["presencial", "online"] | None = None
    location: str | None = Field(None, max_length=255)
    url: str | None = Field(None, max_length=500)
    reason: str | None = Field(None, max_length=2000)
    prep: list[str] | None = None
    questions: str | None = Field(None, max_length=4000)
    status: Literal["agendada", "realizada", "cancelada"] | None = None
    outcome: str | None = Field(None, max_length=6000)


def _check_pro(db: Session, access: Access, proid: str | None) -> None:
    if proid:
        p = db.get(CareProfessional, proid)
        if p is None or p.patient_id != access.patient.id:
            raise not_found("Profissional não encontrado.")


def _aware(dt: datetime, tz: str) -> datetime:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=zone(tz))
    return dt.astimezone(timezone.utc)


@router.post("/p/{pid}/appointments")
def add_appt(body: ApptIn, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("manage_team")
    _check_pro(db, access, body.professional_id)
    if body.url and not body.url.lower().startswith("https://"):
        raise api_error(422, "INVALID_URL", "O link precisa começar com https://")
    data = body.model_dump()
    data["starts_at"] = _aware(body.starts_at, access.patient.timezone)
    a = Appointment(patient_id=access.patient.id, **data)
    db.add(a)
    db.commit()
    pros = {p.id: p for p in db.scalars(select(CareProfessional).where(CareProfessional.patient_id == access.patient.id)).all()}
    return appt_dict(a, pros)


@router.patch("/p/{pid}/appointments/{aid}")
def update_appt(aid: str, body: ApptPatch, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("manage_team")
    a = db.get(Appointment, aid)
    if a is None or a.patient_id != access.patient.id:
        raise not_found()
    data = body.model_dump(exclude_unset=True)
    if "professional_id" in data:
        _check_pro(db, access, data["professional_id"])
    if data.get("url") and not data["url"].lower().startswith("https://"):
        raise api_error(422, "INVALID_URL", "O link precisa começar com https://")
    if data.get("starts_at"):
        data["starts_at"] = _aware(data["starts_at"], access.patient.timezone)
    for k, v in data.items():
        setattr(a, k, v)
    a.updated_at = utcnow()
    db.commit()
    pros = {p.id: p for p in db.scalars(select(CareProfessional).where(CareProfessional.patient_id == access.patient.id)).all()}
    return appt_dict(a, pros)


@router.delete("/p/{pid}/appointments/{aid}")
def delete_appt(aid: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("manage_team")
    a = db.get(Appointment, aid)
    if a is None or a.patient_id != access.patient.id:
        raise not_found()
    db.delete(a)
    db.commit()
    return {"ok": True}


def _ics_escape(text: str) -> str:
    return text.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\r\n", "\\n").replace("\n", "\\n")


def _fold(line: str) -> str:
    raw = line.encode("utf-8")
    if len(raw) <= 74:
        return line
    parts, current = [], b""
    for ch in line:
        b = ch.encode("utf-8")
        if len(current) + len(b) > 73:
            parts.append(current.decode("utf-8"))
            current = b
        else:
            current += b
    parts.append(current.decode("utf-8"))
    return "\r\n ".join(parts)


def _ics(uid: str, start: datetime, end: datetime, summary: str, description: str = "", location: str = "", url: str = "", alarm_min: int = 120) -> str:
    fmt = "%Y%m%dT%H%M%SZ"
    lines = [
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ALN Gym//PT-BR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
        "BEGIN:VEVENT", f"UID:{uid}@alngym", f"DTSTAMP:{utcnow().strftime(fmt)}",
        f"DTSTART:{start.astimezone(timezone.utc).strftime(fmt)}", f"DTEND:{end.astimezone(timezone.utc).strftime(fmt)}",
        f"SUMMARY:{_ics_escape(summary)}",
    ]
    if description:
        lines.append(f"DESCRIPTION:{_ics_escape(description)}")
    if location:
        lines.append(f"LOCATION:{_ics_escape(location)}")
    if url:
        lines.append(f"URL:{url}")
    lines += ["BEGIN:VALARM", f"TRIGGER:-PT{alarm_min}M", "ACTION:DISPLAY", "DESCRIPTION:Lembrete", "END:VALARM", "END:VEVENT", "END:VCALENDAR"]
    return "\r\n".join(_fold(x) for x in lines) + "\r\n"


@router.get("/p/{pid}/appointments/{aid}/calendar.ics")
def appt_ics(aid: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.need_self()
    a = db.get(Appointment, aid)
    if a is None or a.patient_id != access.patient.id:
        raise not_found()
    p = db.get(CareProfessional, a.professional_id) if a.professional_id else None
    title = "Consulta" + (f" · {p.name}" if p else "")
    desc = "\n".join(x for x in [a.reason or "", f"Teleconsulta: {a.url}" if a.url else ""] if x)
    body = _ics(a.id, a.starts_at, a.starts_at + timedelta(minutes=a.duration_min), title, desc, a.location or (p.address if p else "") or "", a.url or "")
    return Response(content=body, media_type="text/calendar; charset=utf-8", headers={"Content-Disposition": 'attachment; filename="consulta.ics"'})


@router.get("/p/{pid}/reminders/feedback.ics")
def feedback_ics(on: date, hour: int = 8, access: Access = Depends(get_access)):
    """Lembrete neutro no Calendário para responder ao retorno do dia seguinte."""
    access.need_self()
    tz = zone(access.patient.timezone)
    start = datetime(on.year, on.month, on.day, max(5, min(hour, 22)), 0, tzinfo=tz)
    body = _ics(f"retorno-{on.isoformat()}-{secrets.token_hex(3)}", start, start + timedelta(minutes=10), "ALN Gym · você tem uma atualização", "Abra o app para responder o retorno do treino.", "", "", 0)
    return Response(content=body, media_type="text/calendar; charset=utf-8", headers={"Content-Disposition": 'attachment; filename="lembrete.ics"'})


# ---------------------------------------------------------------- convites e vínculos


class InviteIn(BaseModel):
    care_professional_id: str | None = None
    recipient_name: str = Field(min_length=2, max_length=120)
    specialty: str
    scopes: list[str] | None = None


def _base_url(request: Request) -> str:
    if settings.public_url:
        return settings.public_url.rstrip("/")
    proto = request.headers.get("x-forwarded-proto") or request.url.scheme
    host = request.headers.get("x-forwarded-host") or request.headers.get("host") or request.url.netloc
    return f"{proto}://{host}"


@router.post("/p/{pid}/invites")
def create_invite(body: InviteIn, request: Request, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("manage_team")
    if body.specialty not in SPECIALTIES:
        raise api_error(422, "INVALID_SPECIALTY", "Especialidade inválida.")
    if body.care_professional_id:
        _check_pro(db, access, body.care_professional_id)
    scopes = [s for s in (body.scopes or SPECIALTY_SCOPES[body.specialty]) if s in ALL_SCOPES]
    token = secrets.token_urlsafe(24)
    inv = Invite(
        patient_id=access.patient.id, care_professional_id=body.care_professional_id, token_hash=token_hash(token),
        scopes=scopes, specialty=body.specialty, recipient_name=body.recipient_name.strip(), expires_at=utcnow() + timedelta(days=7),
    )
    db.add(inv)
    audit(db, access.actor, "invite_created", patient_id=access.patient.id, ref_type="invite", ref_id=inv.id)
    db.commit()
    return {"id": inv.id, "link": f"{_base_url(request)}/convite#{token}", "expires_at": inv.expires_at, "scopes": scopes}


@router.post("/p/{pid}/invites/{iid}/revoke")
def revoke_invite(iid: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("manage_team")
    inv = db.get(Invite, iid)
    if inv is None or inv.patient_id != access.patient.id:
        raise not_found()
    inv.revoked_at = utcnow()
    db.commit()
    return {"ok": True}


@router.post("/p/{pid}/links/{lid}/revoke")
def revoke_link(lid: str, access: Access = Depends(get_access), db: Session = Depends(get_db)):
    access.require("manage_team")
    lk = db.get(CareLink, lid)
    if lk is None or lk.patient_id != access.patient.id:
        raise not_found()
    lk.status = "revoked"
    lk.revoked_at = utcnow()
    for p in db.scalars(select(CareProfessional).where(CareProfessional.linked_user_id == lk.professional_user_id, CareProfessional.patient_id == access.patient.id)).all():
        p.linked_user_id = None
    audit(db, access.actor, "link_revoked", patient_id=access.patient.id, ref_type="link", ref_id=lk.id)
    db.commit()
    return {"ok": True}


class TokenIn(BaseModel):
    token: str = Field(min_length=10, max_length=200)


def _valid_invite(db: Session, token: str) -> Invite:
    inv = db.scalar(select(Invite).where(Invite.token_hash == token_hash(token)))
    if inv is None or inv.used_at is not None or inv.revoked_at is not None or inv.expires_at <= utcnow():
        raise api_error(410, "INVITE_INVALID", "Convite inválido, expirado ou já utilizado.")
    return inv


@router.post("/invites/preview")
def invite_preview(body: TokenIn, request: Request, db: Session = Depends(get_db)):
    if not limiter.allow(f"invite:{client_ip(request)}", 30, 600):
        raise api_error(429, "RATE_LIMIT", "Muitas tentativas. Aguarde alguns minutos.")
    inv = _valid_invite(db, body.token)
    patient = db.get(User, inv.patient_id)
    return {
        "patient_name": patient.display_name if patient else "?",
        "recipient_name": inv.recipient_name,
        "specialty": inv.specialty,
        "specialty_label": SPECIALTY_LABEL.get(inv.specialty, inv.specialty),
        "scopes": inv.scopes,
        "expires_at": inv.expires_at,
    }


class AcceptIn(BaseModel):
    token: str = Field(min_length=10, max_length=200)
    display_name: str | None = Field(None, min_length=2, max_length=120)
    username: str | None = Field(None, min_length=3, max_length=40)
    password: str | None = Field(None, min_length=1, max_length=256)
    registry: str | None = Field(None, max_length=60)


def _session_user(request: Request, db: Session) -> User | None:
    tok = request.cookies.get(COOKIE_NAME)
    if not tok:
        return None
    s = db.get(AuthSession, token_hash(tok))
    if s is None or s.revoked_at is not None or s.expires_at <= utcnow():
        return None
    return db.get(User, s.user_id)


@router.post("/invites/accept")
def invite_accept(body: AcceptIn, request: Request, response: Response, db: Session = Depends(get_db)):
    if not limiter.allow(f"invite:{client_ip(request)}", 30, 600):
        raise api_error(429, "RATE_LIMIT", "Muitas tentativas. Aguarde alguns minutos.")
    inv = _valid_invite(db, body.token)
    current = _session_user(request, db)
    if current is not None:
        if current.role != "professional":
            raise api_error(409, "WRONG_ACCOUNT", "Saia da sua conta de aluno para aceitar este convite como profissional.")
        pro = current
    else:
        if not (body.display_name and body.username and body.password):
            raise api_error(422, "ACCOUNT_REQUIRED", "Informe nome, usuário e senha para criar o acesso profissional.")
        username = body.username.strip().lower()
        if not USERNAME_RE.match(username):
            raise api_error(422, "INVALID_USERNAME", "Use letras minúsculas, números, ponto, hífen ou sublinhado (3 a 40).")
        if db.scalar(select(User.id).where(User.username == username)):
            raise api_error(409, "USERNAME_TAKEN", "Este usuário já existe. Escolha outro.")
        pro = User(username=username, display_name=body.display_name.strip(), role="professional", specialty=inv.specialty,
                   council_id=body.registry, password_hash="!", must_change_password=False, onboarded=True)
        problems = password_problems(body.password, pro)
        if problems:
            raise api_error(422, "WEAK_PASSWORD", problems[0], problems=problems)
        pro.password_hash = hash_password(body.password)
        pro.password_changed_at = utcnow()
        db.add(pro)
        db.flush()
    existing = db.scalar(select(CareLink).where(CareLink.patient_id == inv.patient_id, CareLink.professional_user_id == pro.id, CareLink.status == "active"))
    if existing is None:
        db.add(CareLink(patient_id=inv.patient_id, professional_user_id=pro.id, care_professional_id=inv.care_professional_id, scopes=inv.scopes))
    else:
        existing.scopes = sorted(set(existing.scopes or []) | set(inv.scopes or []))
    if inv.care_professional_id:
        cp = db.get(CareProfessional, inv.care_professional_id)
        if cp is not None:
            cp.linked_user_id = pro.id
    inv.used_at = utcnow()
    inv.used_by_id = pro.id
    audit(db, pro, "invite_accepted", patient_id=inv.patient_id, ref_type="invite", ref_id=inv.id)
    if current is None:
        create_session(db, pro, request, response)
    db.commit()
    return {"user": user_dict(db, pro), "patient_id": inv.patient_id}


@router.get("/pro/patients")
def pro_patients(user: User = Depends(active_user), db: Session = Depends(get_db)):
    if user.role != "professional":
        raise not_found()
    links = db.scalars(select(CareLink).where(CareLink.professional_user_id == user.id, CareLink.status == "active")).all()
    out = []
    for lk in links:
        p = db.get(User, lk.patient_id)
        if p is None or not p.active:
            continue
        open_reviews = len(db.scalars(select(Review.id).where(Review.patient_id == p.id, Review.status == "open")).all())
        hold = db.scalar(select(SafetyHold.id).where(SafetyHold.patient_id == p.id, SafetyHold.status == "active"))
        out.append({
            "patient_id": p.id, "name": p.display_name, "since": lk.created_at, "scopes": lk.scopes,
            "pending": open_reviews, "hold": hold is not None,
        })
    return out


@router.get("/p/{pid}/queue")
def queue(access: Access = Depends(get_access), db: Session = Depends(get_db)):
    """Pendências por tipo e data: pausas, revisões abertas, interrupções e retornos."""
    c = access.can()
    if not (c["view_training"] or c["view_health"]):
        raise not_found()
    pid = access.patient.id
    today = local_today(access.patient.timezone)
    variants = variants_map(db, pid)
    items = []
    for h in db.scalars(select(SafetyHold).where(SafetyHold.patient_id == pid, SafetyHold.status == "active")).all():
        items.append({"type": "hold", "priority": 0, "date": h.created_at, "title": "Pausa por sintomas de alerta",
                      "detail": "; ".join(RED_FLAGS.get(x, x) for x in h.reason_codes or []), "ref_id": h.id})
    kind_title = {
        "pain_during": "Piora durante o exercício", "next_day_worse": "Piora no dia seguinte", "dose_above": "Carga acima do limite",
        "clearance_request": "Pedido de liberação", "progression": "Sugestão de progressão", "equipment": "Equipamento", "other": "Outro pedido",
    }
    for rv in db.scalars(select(Review).where(Review.patient_id == pid, Review.status == "open").order_by(Review.created_at)).all():
        v = variants.get(rv.variant_id) if rv.variant_id else None
        items.append({"type": "review", "kind": rv.kind, "priority": 1 if rv.kind in ("pain_during", "next_day_worse", "dose_above") else 2,
                      "date": rv.created_at, "title": kind_title.get(rv.kind, "Revisão") + (f" · {v.name}" if v else ""),
                      "detail": rv.message, "ref_id": rv.id, "variant_id": rv.variant_id})
    since = today - timedelta(days=14)
    for s in db.scalars(select(WorkoutSession).where(WorkoutSession.patient_id == pid, WorkoutSession.local_date >= since, WorkoutSession.status == "interrupted")).all():
        items.append({"type": "interrupted", "priority": 3, "date": s.started_at, "title": f"Treino interrompido · {weekday_plain(s.local_date)} {s.local_date.strftime('%d/%m')}",
                      "detail": INTERRUPT_REASON_LABELS.get(s.interrupt_reason or "", s.interrupt_reason or ""), "ref_id": s.id})
    for s in db.scalars(select(WorkoutSession).where(WorkoutSession.patient_id == pid, WorkoutSession.local_date >= since, WorkoutSession.local_date < today, WorkoutSession.status.in_(("finished", "interrupted")))).all():
        fb = db.scalar(select(CheckIn.id).where(CheckIn.session_id == s.id, CheckIn.moment == "next_day"))
        strength = any(variants.get(i.variant_id) and variants[i.variant_id].category != "cardio" and i.status in ("done", "partial")
                       for i in db.scalars(select(SessionItem).where(SessionItem.session_id == s.id)).all())
        if not fb and strength:
            items.append({"type": "missing_feedback", "priority": 4, "date": s.started_at,
                          "title": f"Sem retorno registrado · treino de {weekday_plain(s.local_date)} {s.local_date.strftime('%d/%m')}", "detail": "", "ref_id": s.id})
    items.sort(key=lambda x: (x["priority"], x["date"]))
    return items
