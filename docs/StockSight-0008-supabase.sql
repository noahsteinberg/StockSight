-- StockSight only. Run the entire script once in the correct Supabase project
-- as the database owner before deploying the native account release.
-- This is an alternative to the Alembic upgrade, not an additional step.
BEGIN;
SET LOCAL search_path = public;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.alembic_version IN EXCLUSIVE MODE;
DO $guard$
BEGIN
    IF (SELECT count(*) FROM public.alembic_version) <> 1
       OR NOT EXISTS (SELECT 1 FROM public.alembic_version WHERE version_num = '0007_user_preferences')
       OR to_regclass('public.user_identities') IS NULL
       OR to_regclass('public.auth_sessions') IS NULL
       OR to_regclass('public.user_preferences') IS NULL THEN
        RAISE EXCEPTION 'Stop. Expected StockSight at 0007_user_preferences. Check project and migration history.';
    END IF;
END;
$guard$;

-- Running upgrade 0007_user_preferences -> 0008_native_accounts

CREATE TABLE native_accounts (
    user_id VARCHAR(36) NOT NULL,
    email VARCHAR(254) NOT NULL,
    name VARCHAR(80) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    PRIMARY KEY (user_id),
    FOREIGN KEY(user_id) REFERENCES user_identities (id) ON DELETE CASCADE,
    UNIQUE (email)
);

CREATE TABLE auth_attempts (
    bucket VARCHAR(64) NOT NULL,
    attempts INTEGER NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    PRIMARY KEY (bucket)
);

CREATE INDEX ix_auth_attempts_expires_at ON auth_attempts (expires_at);

ALTER TABLE public.native_accounts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.native_accounts FROM PUBLIC;

DO $$ BEGIN
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
                    REVOKE ALL ON TABLE public.native_accounts FROM anon;
                END IF; END; $$;

DO $$ BEGIN
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
                    REVOKE ALL ON TABLE public.native_accounts FROM authenticated;
                END IF; END; $$;

DO $$ BEGIN
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
                    REVOKE ALL ON TABLE public.native_accounts FROM service_role;
                END IF; END; $$;

ALTER TABLE public.auth_attempts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.auth_attempts FROM PUBLIC;

DO $$ BEGIN
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
                    REVOKE ALL ON TABLE public.auth_attempts FROM anon;
                END IF; END; $$;

DO $$ BEGIN
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
                    REVOKE ALL ON TABLE public.auth_attempts FROM authenticated;
                END IF; END; $$;

DO $$ BEGIN
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
                    REVOKE ALL ON TABLE public.auth_attempts FROM service_role;
                END IF; END; $$;

UPDATE alembic_version SET version_num='0008_native_accounts' WHERE alembic_version.version_num = '0007_user_preferences';

COMMIT;


SELECT version_num,
       to_regclass('public.native_accounts') AS accounts_table,
       to_regclass('public.auth_attempts') AS attempts_table
FROM public.alembic_version;
