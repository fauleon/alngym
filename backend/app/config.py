"""Configuração lida do ambiente. Nenhuma credencial fica no código além da senha
inicial temporária do dono (troca obrigatória no primeiro acesso)."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent


def _bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on", "sim"}


@dataclass
class Settings:
    env: str = field(default_factory=lambda: os.getenv("APP_ENV", "development"))
    database_url: str = field(
        default_factory=lambda: os.getenv("DATABASE_URL", f"sqlite:///{(BACKEND_DIR / 'alngym.db').as_posix()}")
    )
    session_days: int = field(default_factory=lambda: int(os.getenv("SESSION_DAYS", "30")))
    owner_username: str = field(default_factory=lambda: os.getenv("OWNER_USERNAME", "auleon.aln"))
    owner_password: str = field(default_factory=lambda: os.getenv("OWNER_INITIAL_PASSWORD", "mudar123"))
    owner_name: str = field(default_factory=lambda: os.getenv("OWNER_DISPLAY_NAME", "Auleon"))
    owner_timezone: str = field(default_factory=lambda: os.getenv("OWNER_TIMEZONE", "America/Sao_Paulo"))
    public_url: str | None = field(default_factory=lambda: os.getenv("PUBLIC_URL") or None)
    static_dir: str = field(default_factory=lambda: os.getenv("STATIC_DIR", str(ROOT_DIR / "frontend" / "dist")))
    extra_origins: tuple[str, ...] = field(
        default_factory=lambda: tuple(o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip())
    )
    seed_demo: bool = field(default_factory=lambda: _bool("SEED_DEMO", False))

    @property
    def is_prod(self) -> bool:
        return self.env == "production"

    @property
    def secure_cookies(self) -> bool:
        return _bool("SECURE_COOKIES", self.is_prod)


settings = Settings()
