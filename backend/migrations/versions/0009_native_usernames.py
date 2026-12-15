"""Username sign-in. Matches docs/StockSight-0009-supabase.sql."""

import sqlalchemy as sa
from alembic import op

revision = "0009_native_usernames"
down_revision = "0008_native_accounts"
branch_labels = None
depends_on = None


def upgrade():
    pg = op.get_context().dialect.name == "postgresql"
    with op.batch_alter_table("native_accounts") as batch:
        batch.add_column(sa.Column("username", sa.String(128), nullable=True))
        batch.alter_column("email", existing_type=sa.String(254), nullable=True)
        batch.create_check_constraint(
            "ck_native_accounts_identifier",
            "username IS NOT NULL OR (email IS NOT NULL AND email ~ '[^[:space:]]')"
            if pg
            else "username IS NOT NULL OR (email IS NOT NULL AND trim(email) <> '')",
        )
        batch.create_check_constraint(
            "ck_native_accounts_username",
            "username IS NULL OR (username <> '' AND username !~ '[@[:space:]]')"
            if pg
            else "username IS NULL OR (username <> '' AND username NOT GLOB '*[ @]*')",
        )
    op.create_index(
        "uq_native_accounts_username_lower",
        "native_accounts",
        [sa.text("lower(username)")],
        unique=True,
    )


def downgrade():
    if op.get_bind().scalar(
        sa.text("SELECT count(*) FROM native_accounts WHERE email IS NULL")
    ):
        raise RuntimeError(
            "Provide an email for username-only accounts before downgrade."
        )
    op.drop_index("uq_native_accounts_username_lower", table_name="native_accounts")
    with op.batch_alter_table("native_accounts") as batch:
        batch.drop_constraint("ck_native_accounts_identifier", type_="check")
        batch.drop_constraint("ck_native_accounts_username", type_="check")
        batch.drop_column("username")
        batch.alter_column("email", existing_type=sa.String(254), nullable=False)
