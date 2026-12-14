"""Native credentials and shared login throttling."""

import sqlalchemy as sa
from alembic import op

revision = "0008_native_accounts"
down_revision = "0007_user_preferences"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "native_accounts",
        sa.Column(
            "user_id",
            sa.String(36),
            sa.ForeignKey("user_identities.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("email", sa.String(254), unique=True, nullable=False),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("password_hash", sa.String(255), nullable=False),
    )
    op.create_table(
        "auth_attempts",
        sa.Column("bucket", sa.String(64), primary_key=True),
        sa.Column("attempts", sa.Integer(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False, index=True),
    )
    if op.get_context().dialect.name == "postgresql":
        for table in ("native_accounts", "auth_attempts"):
            op.execute(f"ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY")
            op.execute(f"REVOKE ALL ON TABLE public.{table} FROM PUBLIC")
            for role in ("anon", "authenticated", "service_role"):
                op.execute(f"""DO $$ BEGIN
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{role}') THEN
                    REVOKE ALL ON TABLE public.{table} FROM {role};
                END IF; END; $$""")


def downgrade():
    op.drop_table("auth_attempts")
    op.drop_table("native_accounts")
