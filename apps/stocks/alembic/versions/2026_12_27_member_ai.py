"""Encrypted member OpenRouter connections."""
from alembic import op
import sqlalchemy as sa

revision = "2026_12_27_member_ai"
down_revision = "2026_12_27_member_workspace"
branch_labels = depends_on = None


def upgrade():
    op.create_table(
        "member_openrouter",
        sa.Column("user_id", sa.String(36), primary_key=True),
        sa.Column("state", sa.String(64)),
        sa.Column("verifier", sa.String()),
        sa.Column("credential", sa.String()),
        sa.Column("next_request", sa.Integer(), nullable=False),
    )
    op.execute("ALTER TABLE public.member_openrouter ENABLE ROW LEVEL SECURITY")
    op.execute("REVOKE ALL ON TABLE public.member_openrouter FROM PUBLIC")
    op.execute("""DO $$ DECLARE r text; BEGIN
        FOR r IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated')
        LOOP EXECUTE format('REVOKE ALL ON TABLE public.member_openrouter FROM %I', r);
        END LOOP;
    END $$;""")


def downgrade():
    op.drop_table("member_openrouter")
