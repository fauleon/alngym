"""Ambiente do Alembic. A conexão vem de app.migrate (mesma do app e dos testes)."""
from __future__ import annotations

from alembic import context

from app.db import Base
from app import models  # noqa: F401  (registra as tabelas)

target_metadata = Base.metadata
connection = context.config.attributes.get("connection")

if connection is None:  # pragma: no cover - uso via linha de comando
    from app.db import configure

    with configure().connect() as conn:
        context.configure(connection=conn, target_metadata=target_metadata, render_as_batch=True)
        with context.begin_transaction():
            context.run_migrations()
else:
    context.configure(connection=connection, target_metadata=target_metadata, render_as_batch=True)
    with context.begin_transaction():
        context.run_migrations()
