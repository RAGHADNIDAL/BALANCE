"""add inbody_reports

Revision ID: b7d2f4a8c613
Revises: e7b3c9a05d18
Create Date: 2026-12-01 14:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b7d2f4a8c613'
down_revision: Union[str, Sequence[str], None] = 'e7b3c9a05d18'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'inbody_reports',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('sex', sa.String(length=10), nullable=False),
        sa.Column('goal', sa.String(length=20), nullable=False),
        sa.Column('weight_kg', sa.Float(), nullable=True),
        sa.Column('fat_percent', sa.Float(), nullable=True),
        sa.Column('values', sa.JSON(), nullable=False),
        sa.Column('report', sa.JSON(), nullable=False),
        sa.Column(
            'created_at',
            sa.DateTime(timezone=True),
            server_default=sa.text('now()'),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(
        op.f('ix_inbody_reports_user_id'),
        'inbody_reports',
        ['user_id'],
        unique=False,
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f('ix_inbody_reports_user_id'), table_name='inbody_reports')
    op.drop_table('inbody_reports')