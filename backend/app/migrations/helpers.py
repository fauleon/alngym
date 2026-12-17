"""Ajudantes idempotentes: as migrações só acrescentam (doc 04, seção 13).

A revisão 0001 cria o esquema completo num banco novo; bancos que já existiam
antes do Alembic são marcados como 0001 e recebem o que falta nas revisões seguintes.
Por isso toda revisão confere se a tabela ou coluna já existe antes de criar.
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op


def has_table(name: str) -> bool:
    return sa.inspect(op.get_bind()).has_table(name)


def has_column(table: str, column: str) -> bool:
    return any(c["name"] == column for c in sa.inspect(op.get_bind()).get_columns(table))


def add_column(table: str, column: sa.Column) -> None:
    if not has_column(table, column.name):
        op.add_column(table, column)


def create_table_from_model(name: str) -> None:
    from app.db import Base

    if not has_table(name):
        Base.metadata.tables[name].create(op.get_bind())
