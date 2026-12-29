"""Isolated per-account sample portfolios. No provider credentials."""
from alembic import op
import sqlalchemy as sa

revision = "2026_12_27_member_workspace"
down_revision = "2026_11_06_daily_updates"
branch_labels = depends_on = None


def upgrade():
    op.create_table(
        "member_workspaces",
        sa.Column("user_id", sa.String(36), primary_key=True),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("portfolio", sa.JSON(), nullable=False),
    )
    op.execute("ALTER TABLE public.member_workspaces ENABLE ROW LEVEL SECURITY")
    op.execute("REVOKE ALL ON TABLE public.alembic_version, public.member_workspaces FROM PUBLIC")
    op.execute("""DO $$ DECLARE r text; BEGIN
        FOR r IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated')
        LOOP EXECUTE format('REVOKE ALL ON TABLE public.alembic_version, public.member_workspaces FROM %I', r);
        END LOOP;
    END $$;""")


def downgrade():
    op.drop_table("member_workspaces")
