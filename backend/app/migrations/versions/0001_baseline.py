"""Esquema base (equivalente ao create_all anterior).

Revision ID: 0001
"""
from __future__ import annotations

from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    from app.db import Base

    Base.metadata.create_all(op.get_bind(), checkfirst=True)


def downgrade() -> None:  # pragma: no cover
    raise NotImplementedError("Migrações só acrescentam; restaure um backup para voltar.")
