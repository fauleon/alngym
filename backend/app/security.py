"""Autenticação, sessões, CSRF, limite de tentativas e controle de acesso.

- Senhas: Argon2id (parâmetros mínimos recomendados pela OWASP: m=19 MiB, t=2, p=1).
- Sessão: token aleatório em cookie HttpOnly/SameSite=Lax (Secure em produção);
  no banco fica só o SHA-256 do token.
- CSRF: toda mutação em /api exige o cabeçalho X-ALN-CSRF e Origin do mesmo site.
- Acesso a dados: sempre validado no servidor por paciente, vínculo e escopo.
"""
from __future__ import annotations

import hashlib
import secrets
import threading
import time
from collections import deque
from dataclasses import dataclass, field
from datetime import timedelta
from urllib.parse import urlparse

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi.encoders import jsonable_encoder
from fastapi import Depends, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

from .clock import utcnow
from .config import settings
from .db import get_db
from .errors import api_error, not_found
from .models import AuditEvent, AuthSession, CareLink, User

ph = PasswordHasher(time_cost=2, memory_cost=19456, parallelism=1)
_DUMMY_HASH = ph.hash("senha-que-nao-existe-" + secrets.token_hex(8))

COOKIE_NAME = "__Host-alngym" if settings.secure_cookies else "alngym_session"
CSRF_HEADER = "x-aln-csrf"

ALL_SCOPES = {
    "training_read",
    "training_write",
    "clinical_write",
    "nutrition_read",
    "nutrition_write",
    "health_read",
}

SPECIALTY_SCOPES = {
    "medico_esporte": ["training_read", "training_write", "clinical_write", "nutrition_read", "health_read"],
    "fisioterapeuta": ["training_read", "training_write", "clinical_write", "health_read"],
    "ortopedista": ["training_read", "clinical_write", "health_read"],
    "nutricionista": ["nutrition_read", "nutrition_write", "health_read", "training_read"],
    "educador_fisico": ["training_read", "training_write", "health_read"],
    "outro": ["training_read", "health_read"],
}

SPECIALTY_LABEL = {
    "medico_esporte": "médico do esporte",
    "fisioterapeuta": "fisioterapeuta",
    "ortopedista": "ortopedista",
    "nutricionista": "nutricionista",
    "educador_fisico": "educador físico",
    "outro": "profissional de saúde",
}


# ---------------------------------------------------------------- senhas


def hash_password(password: str) -> str:
    return ph.hash(password)


def verify_password(password_hash: str | None, password: str) -> bool:
    try:
        return ph.verify(password_hash or _DUMMY_HASH, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


COMMON_PASSWORDS = {
    "mudar123", "mudar1234", "mudar12345", "12345678", "123456789", "1234567890", "password", "password1",
    "senha123", "senha1234", "senha12345", "qwerty123", "abc12345", "11111111", "00000000", "iloveyou",
    "academia123", "treino123", "brasil123", "123mudar", "admin123", "admin1234", "gympass123", "wellhub123",
}


def password_problems(new: str, user: User | None = None, current: str | None = None) -> list[str]:
    problems: list[str] = []
    if len(new) < 10:
        problems.append("Use pelo menos 10 caracteres.")
    if len(new) > 128:
        problems.append("Use no máximo 128 caracteres.")
    if new.lower() in COMMON_PASSWORDS or len(set(new)) < 4:
        problems.append("Essa senha é muito comum. Escolha outra.")
    if current and new == current:
        problems.append("A nova senha precisa ser diferente da atual.")
    if user is not None:
        uname = user.username.lower().split("@")[0]
        if len(uname) >= 4 and uname in new.lower():
            problems.append("Não use o seu nome de usuário na senha.")
    return problems


# ---------------------------------------------------------------- limite de tentativas


class RateLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque] = {}
        self._lock = threading.Lock()

    def allow(self, key: str, limit: int, window_s: int) -> bool:
        now = time.monotonic()
        with self._lock:
            q = self._hits.setdefault(key, deque())
            while q and now - q[0] > window_s:
                q.popleft()
            if len(q) >= limit:
                return False
            q.append(now)
            return True

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


limiter = RateLimiter()


def client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else "?"


# ---------------------------------------------------------------- sessões


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def device_label(ua: str) -> str:
    ua_l = ua.lower()
    if "iphone" in ua_l:
        device = "iPhone"
    elif "ipad" in ua_l:
        device = "iPad"
    elif "android" in ua_l:
        device = "Android"
    elif "macintosh" in ua_l or "mac os" in ua_l:
        device = "Mac"
    elif "windows" in ua_l:
        device = "Windows"
    elif "linux" in ua_l:
        device = "Linux"
    else:
        device = "Dispositivo"
    if "edg/" in ua_l:
        browser = "Edge"
    elif "crios" in ua_l or ("chrome" in ua_l and "safari" in ua_l):
        browser = "Chrome"
    elif "firefox" in ua_l or "fxios" in ua_l:
        browser = "Firefox"
    elif "safari" in ua_l:
        browser = "Safari"
    elif "testclient" in ua_l or "python" in ua_l:
        browser = "Teste"
    else:
        browser = "Navegador"
    return f"{device} · {browser}"


def create_session(db: Session, user: User, request: Request, response: Response) -> AuthSession:
    token = secrets.token_urlsafe(32)
    now = utcnow()
    ua = (request.headers.get("user-agent") or "")[:300]
    sess = AuthSession(
        id=token_hash(token),
        user_id=user.id,
        created_at=now,
        last_seen_at=now,
        expires_at=now + timedelta(days=settings.session_days),
        user_agent=ua,
        device_label=device_label(ua),
    )
    db.add(sess)
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=settings.session_days * 86400,
        httponly=True,
        secure=settings.secure_cookies,
        samesite="lax",
        path="/",
    )
    return sess


def clear_cookie(response: Response) -> None:
    response.delete_cookie(COOKIE_NAME, path="/", secure=settings.secure_cookies, httponly=True, samesite="lax")


@dataclass
class AuthContext:
    user: User
    session: AuthSession


def auth_context(request: Request, db: Session = Depends(get_db)) -> AuthContext:
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        raise api_error(401, "UNAUTHENTICATED", "Entre para continuar.")
    sess = db.get(AuthSession, token_hash(token))
    now = utcnow()
    if sess is None or sess.revoked_at is not None or sess.expires_at <= now:
        raise api_error(401, "SESSION_EXPIRED", "Sua sessão expirou. Entre novamente.")
    user = db.get(User, sess.user_id)
    if user is None or not user.active:
        raise api_error(401, "UNAUTHENTICATED", "Entre para continuar.")
    if (now - sess.last_seen_at) > timedelta(minutes=5):
        sess.last_seen_at = now
        sess.expires_at = now + timedelta(days=settings.session_days)
        db.commit()
    return AuthContext(user=user, session=sess)


def auth_user(ctx: AuthContext = Depends(auth_context)) -> User:
    """Usuário autenticado, mesmo com troca de senha pendente."""
    return ctx.user


def active_user(ctx: AuthContext = Depends(auth_context)) -> User:
    """Usuário autenticado e com a senha definitiva."""
    if ctx.user.must_change_password:
        raise api_error(403, "PASSWORD_CHANGE_REQUIRED", "Troque a senha temporária para continuar.")
    return ctx.user


def admin_user(user: User = Depends(active_user)) -> User:
    if not user.is_admin:
        raise not_found()
    return user


# ---------------------------------------------------------------- acesso ao paciente


@dataclass
class Access:
    actor: User
    patient: User
    is_self: bool
    scopes: set[str] = field(default_factory=set)
    link: CareLink | None = None
    # vínculos ativos do paciente (para saber se o modo é acompanhado)
    patient_links: list[CareLink] = field(default_factory=list)

    def need(self, scope: str) -> None:
        if self.is_self:
            return
        if scope not in self.scopes:
            # Mesmo comportamento de "não encontrado" para não revelar dados.
            raise not_found()

    def need_self(self) -> None:
        if not self.is_self:
            raise api_error(403, "SELF_ONLY", "Somente o próprio aluno pode registrar isto.")

    def _team_has(self, scope: str) -> bool:
        return any(scope in (link.scopes or []) for link in self.patient_links)

    @property
    def accompanied(self) -> bool:
        """Modo acompanhado: há profissional vinculado com atribuição clínica."""
        return self._team_has("clinical_write")

    @property
    def actor_label(self) -> str:
        if self.is_self:
            return self.actor.display_name
        spec = SPECIALTY_LABEL.get(self.actor.specialty or "outro", "profissional")
        return f"{self.actor.display_name} ({spec})"

    def can(self) -> dict[str, bool]:
        s = self.is_self
        return {
            "log_training": s,
            "edit_plan": (s and not self._team_has("training_write")) or ((not s) and "training_write" in self.scopes),
            "record_clearance": s and not self.accompanied,
            "request_review": s,
            "publish_clearance": (not s) and "clinical_write" in self.scopes,
            "record_restriction": s or "clinical_write" in self.scopes,
            "release_hold": (s and not self.accompanied) or ((not s) and "clinical_write" in self.scopes),
            "resolve_review": (s and not self.accompanied) or ((not s) and "clinical_write" in self.scopes),
            "edit_nutrition": (s and not self._team_has("nutrition_write")) or ((not s) and "nutrition_write" in self.scopes),
            "log_nutrition": s,
            "manage_team": s,
            "manage_gyms": s,
            "view_training": s or "training_read" in self.scopes,
            "view_nutrition": s or "nutrition_read" in self.scopes,
            "view_health": s or "health_read" in self.scopes,
        }

    def require(self, capability: str) -> None:
        if not self.can().get(capability):
            raise api_error(403, "NOT_ALLOWED", "Você não tem permissão para esta ação.")


def _active_links(db: Session, patient_id: str) -> list[CareLink]:
    return list(
        db.scalars(select(CareLink).where(CareLink.patient_id == patient_id, CareLink.status == "active")).all()
    )


def get_access(pid: str, user: User = Depends(active_user), db: Session = Depends(get_db)) -> Access:
    if pid in ("me", user.id):
        if user.role != "athlete":
            raise not_found()
        return Access(actor=user, patient=user, is_self=True, scopes=set(ALL_SCOPES), patient_links=_active_links(db, user.id))
    link = db.scalar(
        select(CareLink).where(
            CareLink.patient_id == pid, CareLink.professional_user_id == user.id, CareLink.status == "active"
        )
    )
    if link is None:
        raise not_found()
    patient = db.get(User, pid)
    if patient is None or not patient.active:
        raise not_found()
    return Access(
        actor=user,
        patient=patient,
        is_self=False,
        scopes=set(link.scopes or []),
        link=link,
        patient_links=_active_links(db, pid),
    )


# ---------------------------------------------------------------- auditoria


def audit(db: Session, actor: User | None, action: str, patient_id: str | None = None,
          ref_type: str | None = None, ref_id: str | None = None, **detail) -> None:
    db.add(
        AuditEvent(
            actor_id=actor.id if actor else None,
            patient_id=patient_id,
            action=action,
            ref_type=ref_type,
            ref_id=ref_id,
            detail=jsonable_encoder(detail),
        )
    )


# ---------------------------------------------------------------- CSRF e cabeçalhos


def _same_origin(origin: str, request: Request) -> bool:
    host = request.headers.get("x-forwarded-host") or request.headers.get("host") or ""
    netloc = urlparse(origin).netloc
    if netloc and netloc == host:
        return True
    return origin.rstrip("/") in settings.extra_origins


class CSRFMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        if request.url.path.startswith("/api/") and request.method in {"POST", "PUT", "PATCH", "DELETE"}:
            if request.headers.get(CSRF_HEADER) != "1":
                return JSONResponse({"detail": {"code": "CSRF", "message": "Requisição recusada."}}, status_code=403)
            origin = request.headers.get("origin")
            if origin and origin != "null" and not _same_origin(origin, request):
                return JSONResponse({"detail": {"code": "CSRF", "message": "Origem não permitida."}}, status_code=403)
        return await call_next(request)


CSP = "; ".join(
    [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "font-src 'self' data:",
        "connect-src 'self' https://overpass-api.de https://overpass.kumi.systems https://nominatim.openstreetmap.org",
        "media-src 'self' blob:",
        "worker-src 'self'",
        "manifest-src 'self'",
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "object-src 'none'",
    ]
)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        response = await call_next(request)
        h = response.headers
        h.setdefault("X-Content-Type-Options", "nosniff")
        h.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        h.setdefault("X-Frame-Options", "DENY")
        h.setdefault("Permissions-Policy", "geolocation=(self), camera=(self), microphone=(), payment=(), usb=()")
        h.setdefault("Cross-Origin-Opener-Policy", "same-origin")
        if not request.url.path.startswith("/api/"):
            h.setdefault("Content-Security-Policy", CSP)
        else:
            # Dados pessoais e clínicos nunca ficam em cache de navegador ou proxy.
            h.setdefault("Cache-Control", "no-store")
        if settings.is_prod:
            h.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
        return response
