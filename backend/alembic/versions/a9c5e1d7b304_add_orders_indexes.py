"""add indexes on orders.created_at and orders.status

The admin dashboard, the reports and the orders filter all search orders
by date and by status. An index lets the database jump to the right rows
instead of reading the whole table.

Revision ID: a9c5e1d7b304
Revises: b7d2f4a8c613
Create Date: 2026-12-05 18:00:00.000000

"""
from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = 'a9c5e1d7b304'
down_revision: Union[str, Sequence[str], None] = 'b7d2f4a8c613'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_index('ix_orders_created_at', 'orders', ['created_at'])
    op.create_index('ix_orders_status', 'orders', ['status'])


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index('ix_orders_status', table_name='orders')
    op.drop_index('ix_orders_created_at', table_name='orders')