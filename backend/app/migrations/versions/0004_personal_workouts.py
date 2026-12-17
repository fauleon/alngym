"""Owner-editable workout library and date overrides."""
from app.migrations.helpers import create_table_from_model
revision = '0004'
down_revision = '0003'
branch_labels = None
depends_on = None

def upgrade():
    create_table_from_model('personal_workouts')
    create_table_from_model('workout_schedules')

def downgrade():
    raise RuntimeError('Preserve personal plans and historical snapshots.')
