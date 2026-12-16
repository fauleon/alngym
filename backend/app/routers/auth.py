from __future__ import annotations

import hashlib
import math
import secrets
from datetime import timedelta

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..clock import utcnow
from ..db import get_db
from ..errors import api_error
from ..models import AuthSession, RecoveryCode, User
from ..security import (
    AuthContext,
    audit,
    auth_context,
    clear_cookie,
    client_ip,
    create_session,
    hash_password,
    limiter,
    password_problems,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])

CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


class LoginIn(BaseModel):
    username: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=1, max_length=256)


class ChangePasswordIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=256)
    new_password: str = Field(min_length=1, max_length=256)


class RecoverIn(BaseModel):
    username: str = Field(min_length=1, max_length=255)
    code: str = Field(min_length=4, max_length=40)
    new_password: str = Field(min_length=1, max_length=256)


class RegenerateIn(BaseModel):
    password: str = Field(min_length=1, max_length=256)


def user_dict(db: Session, u: User) -> dict:
    remaining = db.scalar(
        select(RecoveryCode.id).where(RecoveryCode.user_id == u.id, RecoveryCode.used_at.is_(None)).limit(1)
    )
    return {
        "id": u.id,
        "username": u.username,
        "display_name": u.display_name,
        "email": u.email,
        "role": u.role,
        "is_admin": u.is_admin,
        "specialty": u.specialty,
        "registry": u.council_id,
        "must_change_password": u.must_change_password,
        "onboarded": u.onboarded,
        "timezone": u.timezone,
        "regions": u.regions or [],
        "goals": u.goals,
        "prefs": u.prefs or {},
        "current_gym_id": u.current_gym_id,
        "has_recovery_codes": remaining is not None,
        "password_changed_at": u.password_changed_at,
        "created_at": u.created_at,
    }


def _normalize_code(code: str) -> str:
    return "".join(ch for ch in code.upper() if ch.isalnum())


def _code_hash(code: str) -> str:
    return hashlib.sha256(_normalize_code(code).encode()).hexdigest()


def generate_recovery_codes(db: Session, user: User, count: int = 8) -> list[str]:
    for rc in db.scalars(select(RecoveryCode).where(RecoveryCode.user_id == user.id)).all():
        db.delete(rc)
    codes = []
    for _ in range(count):
        raw = "".join(secrets.choice(CODE_ALPHABET) for _ in range(8))
        code = f"{raw[:4]}-{raw[4:]}"
        codes.append(code)
        db.add(RecoveryCode(user_id=user.id, code_hash=_code_hash(code)))
    return codes


@router.post("/login")
def login(body: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    ip = client_ip(request)
    if not limiter.allow(f"login:{ip}", 20, 300):
        raise api_error(429, "RATE_LIMIT", "Muitas tentativas. Aguarde alguns minutos e tente de novo.")
    ident = body.username.strip().lower()
    user = db.scalar(select(User).where(or_(User.username == ident, User.email == ident)))
    now = utcnow()
    if user is not None and user.locked_until is not None and user.locked_until > now:
        minutes = max(1, math.ceil((user.locked_until - now).total_seconds() / 60))
        raise api_error(429, "LOCKED", f"Muitas tentativas. Tente novamente em {minutes} min.")
    ok = verify_password(user.password_hash if user else None, body.password)
    if user is None or not ok or not user.active:
        if user is not None:
            user.failed_logins = (user.failed_logins or 0) + 1
            if user.failed_logins >= 5:
                user.locked_until = now + timedelta(minutes=min(60, 5 * 2 ** (user.failed_logins - 5)))
            audit(db, user, "login_failed", ip=ip)
            db.commit()
        raise api_error(401, "INVALID_CREDENTIALS", "Usuário ou senha incorretos.")
    user.failed_logins = 0
    user.locked_until = None
    create_session(db, user, request, response)
    audit(db, user, "login", ip=ip)
    db.commit()
    return {"user": user_dict(db, user)}


@router.post("/logout")
def logout(response: Response, ctx: AuthContext = Depends(auth_context), db: Session = Depends(get_db)):
    ctx.session.revoked_at = utcnow()
    db.commit()
    clear_cookie(response)
    return {"ok": True}


@router.get("/me")
def me(ctx: AuthContext = Depends(auth_context), db: Session = Depends(get_db)):
    return {"user": user_dict(db, ctx.user), "session_id": ctx.session.id[:12]}


@router.post("/change-password")
def change_password(body: ChangePasswordIn, ctx: AuthContext = Depends(auth_context), db: Session = Depends(get_db)):
    user = ctx.user
    if not verify_password(user.password_hash, body.current_password):
        raise api_error(400, "WRONG_PASSWORD", "A senha atual não confere.")
    problems = password_problems(body.new_password, user, body.current_password)
    if problems:
        raise api_error(422, "WEAK_PASSWORD", problems[0], problems=problems)
    first_time = user.must_change_password
    user.password_hash = hash_password(body.new_password)
    user.must_change_password = False
    user.password_changed_at = utcnow()
    # Encerra as outras sessões; a atual continua.
    for s in db.scalars(
        select(AuthSession).where(AuthSession.user_id == user.id, AuthSession.id != ctx.session.id, AuthSession.revoked_at.is_(None))
    ).all():
        s.revoked_at = utcnow()
    has_codes = db.scalar(select(RecoveryCode.id).where(RecoveryCode.user_id == user.id, RecoveryCode.used_at.is_(None)).limit(1))
    codes = generate_recovery_codes(db, user) if (first_time or not has_codes) else None
    audit(db, user, "password_changed", first_time=first_time)
    db.commit()
    return {"user": user_dict(db, user), "recovery_codes": codes}


@router.post("/recovery-codes")
def regenerate_codes(body: RegenerateIn, ctx: AuthContext = Depends(auth_context), db: Session = Depends(get_db)):
    if not verify_password(ctx.user.password_hash, body.password):
        raise api_error(400, "WRONG_PASSWORD", "A senha atual não confere.")
    codes = generate_recovery_codes(db, ctx.user)
    audit(db, ctx.user, "recovery_codes_regenerated")
    db.commit()
    return {"recovery_codes": codes}


@router.post("/recover")
def recover(body: RecoverIn, request: Request, db: Session = Depends(get_db)):
    ip = client_ip(request)
    if not limiter.allow(f"recover:{ip}", 10, 900):
        raise api_error(429, "RATE_LIMIT", "Muitas tentativas. Aguarde alguns minutos.")
    generic = api_error(400, "RECOVERY_FAILED", "Não foi possível redefinir. Confira o usuário e o código de recuperação.")
    ident = body.username.strip().lower()
    user = db.scalar(select(User).where(or_(User.username == ident, User.email == ident)))
    if user is None or not user.active:
        raise generic
    rc = db.scalar(
        select(RecoveryCode).where(
            RecoveryCode.user_id == user.id, RecoveryCode.code_hash == _code_hash(body.code), RecoveryCode.used_at.is_(None)
        )
    )
    if rc is None:
        audit(db, user, "recovery_failed", ip=ip)
        db.commit()
        raise generic
    problems = password_problems(body.new_password, user)
    if problems:
        raise api_error(422, "WEAK_PASSWORD", problems[0], problems=problems)
    now = utcnow()
    rc.used_at = now
    user.password_hash = hash_password(body.new_password)
    user.must_change_password = False
    user.password_changed_at = now
    user.failed_logins = 0
    user.locked_until = None
    for s in db.scalars(select(AuthSession).where(AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None))).all():
        s.revoked_at = now
    audit(db, user, "password_recovered", ip=ip)
    db.commit()
    return {"ok": True, "message": "Senha redefinida. Entre com a nova senha."}
