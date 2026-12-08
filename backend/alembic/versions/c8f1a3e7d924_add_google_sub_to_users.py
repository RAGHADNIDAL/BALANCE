"""add google_sub to users

Revision ID: c8f1a3e7d924
Revises: a9c5e1d7b304
Create Date: 2026-12-06
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "c8f1a3e7d924"
down_revision: Union[str, Sequence[str], None] = "a9c5e1d7b304"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("google_sub", sa.String(length=64), nullable=True),
    )
    op.create_index(
        "ix_users_google_sub", "users", ["google_sub"], unique=True
    )


def downgrade() -> None:
    op.drop_index("ix_users_google_sub", table_name="users")
    op.drop_column("users", "google_sub")