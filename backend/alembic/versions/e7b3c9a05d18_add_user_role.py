"""add users.role

Revision ID: e7b3c9a05d18
Revises: c4e8a1f27d56
Create Date: 2026-11-27 18:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'e7b3c9a05d18'
down_revision: Union[str, Sequence[str], None] = 'c4e8a1f27d56'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # every existing user becomes a normal customer
    op.add_column(
        'users',
        sa.Column('role', sa.String(length=10), server_default='user', nullable=False),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('users', 'role')