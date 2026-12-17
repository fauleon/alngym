"""Catálogo com semáforo, fontes, treinos prontos, limites, ajustes de dia e perfil clínico.

Revision ID: 0002
"""
from __future__ import annotations

import sqlalchemy as sa

from app.migrations.helpers import add_column, create_table_from_model

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

JSON_OBJ = sa.text("'{}'")
JSON_LIST = sa.text("'[]'")
FALSE = sa.false()


def upgrade() -> None:
    add_column("users", sa.Column("clinical_profile", sa.JSON(), nullable=False, server_default=JSON_OBJ))

    for col in (
        sa.Column("base_color", sa.String(10), nullable=True),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("limit_text", sa.Text(), nullable=True),
        sa.Column("group_key", sa.String(30), nullable=True),
        sa.Column("location", sa.String(12), nullable=True),
        sa.Column("phase", sa.String(10), nullable=True),
        sa.Column("knee_min", sa.Integer(), nullable=True),
        sa.Column("knee_max", sa.Integer(), nullable=True),
        sa.Column("sources", sa.JSON(), nullable=False, server_default=JSON_LIST),
        sa.Column("swaps", sa.JSON(), nullable=False, server_default=JSON_LIST),
        sa.Column("catalog_tag", sa.String(20), nullable=True),
        sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.true()),
    ):
        add_column("exercise_variants", col)

    for col in (
        sa.Column("program", sa.JSON(), nullable=True),
        sa.Column("origin_template", sa.String(60), nullable=True),
        sa.Column("needs_review", sa.Boolean(), nullable=False, server_default=FALSE),
        sa.Column("confirmed_by", sa.String(120), nullable=True),
        sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True),
    ):
        add_column("plan_versions", col)

    for col in (
        sa.Column("block", sa.String(12), nullable=True),
        sa.Column("essential", sa.Boolean(), nullable=False, server_default=FALSE),
        sa.Column("effort_max", sa.Integer(), nullable=True),
        sa.Column("hold_s_max", sa.Integer(), nullable=True),
        sa.Column("limit_ack", sa.Boolean(), nullable=False, server_default=FALSE),
    ):
        add_column("plan_items", col)

    add_column("checkins", sa.Column("leg_symptoms", sa.String(12), nullable=True))

    for col in (
        sa.Column("location", sa.String(12), nullable=False, server_default="academia"),
        sa.Column("short", sa.Boolean(), nullable=False, server_default=FALSE),
        sa.Column("source_weekday", sa.Integer(), nullable=True),
    ):
        add_column("workout_sessions", col)

    for table in ("evidence", "workout_templates", "patient_limits", "day_overrides"):
        create_table_from_model(table)


def downgrade() -> None:  # pragma: no cover
    raise NotImplementedError("Migrações só acrescentam; restaure um backup para voltar.")
