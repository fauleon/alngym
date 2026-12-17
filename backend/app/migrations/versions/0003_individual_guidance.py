"""Individual scope and execution adjustments; no inferred clinical permissions."""
import sqlalchemy as sa
from app.migrations.helpers import add_column, create_table_from_model

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade():
    for column in (
        sa.Column("scope", sa.JSON(), nullable=True),
        sa.Column("precautions", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("frequency_per_week", sa.Integer(), nullable=True),
        sa.Column("daily", sa.Boolean(), nullable=False, server_default=sa.false()),
    ):
        add_column("clearances", column)
    create_table_from_model("execution_adjustments")


def downgrade():
    raise RuntimeError("Preserve guidance and audit history; restore a backup for rollback.")
