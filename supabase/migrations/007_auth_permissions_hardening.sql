BEGIN;

-- =============================================
-- SentinelSOC Authentication Security
-- Phase 6.3.6.1
-- Principle of Least Privilege
-- =============================================

-- 1. Enable row-level security

ALTER TABLE public.user_sessions
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.auth_audit_logs
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.login_attempts
    ENABLE ROW LEVEL SECURITY;


-- 2. Remove existing permissions

REVOKE ALL PRIVILEGES
    ON TABLE public.user_sessions
    FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL PRIVILEGES
    ON TABLE public.auth_audit_logs
    FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL PRIVILEGES
    ON TABLE public.login_attempts
    FROM PUBLIC, anon, authenticated, service_role;


-- 3. Grant minimum server-side permissions

GRANT SELECT, INSERT, UPDATE, DELETE
    ON TABLE public.user_sessions
    TO service_role;

GRANT SELECT, INSERT
    ON TABLE public.auth_audit_logs
    TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE
    ON TABLE public.login_attempts
    TO service_role;

COMMIT;
