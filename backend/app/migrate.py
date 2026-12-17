"""Migração do banco com Alembic (substitui o create_all na inicialização).

- Banco novo: aplica 0001 (esquema completo) e as revisões seguintes.
- Banco criado antes do Alembic (tabela users sem alembic_version): marca 0001 e
  aplica só o que falta. As revisões são aditivas e idempotentes.
"""
from __future__ import annotations

from pathlib import Path

import sqlalchemy as sa
from alembic import command
from alembic.config import Config

MIGRATIONS = Path(__file__).with_name("migrations")


def alembic_config(connection=None) -> Config:
    cfg = Config()
    cfg.set_main_option("script_location", str(MIGRATIONS))
    if connection is not None:
        cfg.attributes["connection"] = connection
    return cfg


def run_migrations(engine) -> None:
    with engine.begin() as conn:
        insp = sa.inspect(conn)
        cfg = alembic_config(conn)
        if insp.has_table("users") and not insp.has_table("alembic_version"):
            command.stamp(cfg, "0001")
        command.upgrade(cfg, "head")


def current_revision(engine) -> str | None:
    with engine.connect() as conn:
        if not sa.inspect(conn).has_table("alembic_version"):
            return None
        return conn.execute(sa.text("select version_num from alembic_version")).scalar()
