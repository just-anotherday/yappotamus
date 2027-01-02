"""Protect migration metadata

Revision ID: 640c27716f6f
Revises: 2026_12_27_member_ai
Create Date: 2027-01-01 16:51:57.188253

"""
from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = '640c27716f6f'
down_revision: Union[str, Sequence[str], None] = '2026_12_27_member_ai'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.execute("ALTER TABLE public.alembic_version ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    """Downgrade schema."""
    op.execute("ALTER TABLE public.alembic_version DISABLE ROW LEVEL SECURITY")
