-- StockSight 0009 | Supabase SQL Editor
-- In the StockSight project, run this entire file once as the database owner.
-- Requires 0008_native_accounts. Do not rerun 0008 or run this after Alembic 0009.
-- Existing accounts keep their email and name. No usernames are assigned to them.
-- This prepares the schema only. The application update is separate.

BEGIN;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.alembic_version IN EXCLUSIVE MODE;

DO $guard$
BEGIN
    IF (SELECT count(*) FROM public.alembic_version) <> 1
       OR NOT EXISTS (SELECT 1 FROM public.alembic_version
                      WHERE version_num = '0008_native_accounts')
       OR to_regclass('public.native_accounts') IS NULL
       OR to_regclass('public.auth_attempts') IS NULL
       OR to_regclass('public.user_identities') IS NULL THEN
        RAISE EXCEPTION 'Stop. Verify the StockSight project and migration version. Expected 0008_native_accounts.';
    END IF;
END;
$guard$;

-- Keep the existing email uniqueness constraint. A NULL email is allowed
-- only for an account with a username. Reserve @ for email sign-in.
ALTER TABLE public.native_accounts
    ADD COLUMN username varchar(128),
    ALTER COLUMN email DROP NOT NULL,
    ADD CONSTRAINT ck_native_accounts_identifier CHECK (
        username IS NOT NULL OR (email IS NOT NULL AND email ~ '[^[:space:]]')
    ),
    ADD CONSTRAINT ck_native_accounts_username CHECK (
        username IS NULL OR (username <> '' AND username !~ '[@[:space:]]')
    );

CREATE UNIQUE INDEX uq_native_accounts_username_lower
    ON public.native_accounts (lower(username));

UPDATE public.alembic_version
SET version_num = '0009_native_usernames'
WHERE version_num = '0008_native_accounts';

COMMIT;

-- Expected result: 0009_native_usernames | YES | YES | true
SELECT v.version_num,
       e.is_nullable AS email_optional,
       u.is_nullable AS username_optional,
       i.indisunique AND i.indisvalid AS username_index_ready
FROM public.alembic_version v
JOIN information_schema.columns e
  ON e.table_schema = 'public' AND e.table_name = 'native_accounts' AND e.column_name = 'email'
JOIN information_schema.columns u
  ON u.table_schema = 'public' AND u.table_name = 'native_accounts' AND u.column_name = 'username'
JOIN pg_catalog.pg_index i
  ON i.indexrelid = 'public.uq_native_accounts_username_lower'::regclass;
