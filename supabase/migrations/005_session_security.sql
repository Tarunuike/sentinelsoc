BEGIN;

-- =============================================
-- 1. USER SESSIONS
-- =============================================

CREATE TABLE public.user_sessions (
    id UUID PRIMARY KEY,

    user_id UUID NOT NULL
        REFERENCES public.profiles(id)
        ON DELETE CASCADE,

    created_at TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    last_activity_at TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    expires_at TIMESTAMPTZ NOT NULL
        DEFAULT (NOW() + INTERVAL '8 hours'),

    revoked_at TIMESTAMPTZ,

    revoke_reason TEXT,

    ip_address INET,

    user_agent TEXT,

    CONSTRAINT valid_session_expiry
        CHECK (expires_at > created_at),

    CONSTRAINT valid_session_activity
        CHECK (last_activity_at >= created_at)
);

CREATE INDEX idx_user_sessions_user
    ON public.user_sessions(user_id);

CREATE INDEX idx_user_sessions_activity
    ON public.user_sessions(last_activity_at);

CREATE INDEX idx_user_sessions_expiry
    ON public.user_sessions(expires_at);

CREATE INDEX idx_user_sessions_active
    ON public.user_sessions(user_id, expires_at)
    WHERE revoked_at IS NULL;


-- =============================================
-- 2. AUTHENTICATION AUDIT LOGS
-- =============================================

CREATE TABLE public.auth_audit_logs (
    id UUID PRIMARY KEY
        DEFAULT gen_random_uuid(),

    user_id UUID
        REFERENCES public.profiles(id)
        ON DELETE SET NULL,

    session_id UUID
        REFERENCES public.user_sessions(id)
        ON DELETE SET NULL,

    event_type TEXT NOT NULL
        CHECK (event_type IN (
            'login_success',
            'login_failed',
            'logout',
            'session_expired',
            'session_revoked',
            'access_denied',
            'rate_limit_exceeded'
        )),

    severity TEXT NOT NULL DEFAULT 'info'
        CHECK (severity IN (
            'info',
            'low',
            'medium',
            'high',
            'critical'
        )),

    ip_address INET,

    user_agent TEXT,

    details JSONB NOT NULL DEFAULT '{}'::JSONB,

    created_at TIMESTAMPTZ NOT NULL
        DEFAULT NOW()
);

CREATE INDEX idx_auth_audit_user
    ON public.auth_audit_logs(user_id);

CREATE INDEX idx_auth_audit_event
    ON public.auth_audit_logs(event_type);

CREATE INDEX idx_auth_audit_timestamp
    ON public.auth_audit_logs(created_at DESC);


-- =============================================
-- 3. LOGIN ATTEMPTS
-- =============================================

CREATE TABLE public.login_attempts (
    id UUID PRIMARY KEY
        DEFAULT gen_random_uuid(),

    identifier_hash TEXT NOT NULL
        CHECK (
            identifier_hash ~ '^[0-9a-f]{64}$'
        ),

    ip_address INET,

    successful BOOLEAN NOT NULL DEFAULT FALSE,

    attempted_at TIMESTAMPTZ NOT NULL
        DEFAULT NOW()
);

CREATE INDEX idx_login_attempts_identifier
    ON public.login_attempts(
        identifier_hash,
        attempted_at DESC
    );

CREATE INDEX idx_login_attempts_ip
    ON public.login_attempts(
        ip_address,
        attempted_at DESC
    );


-- =============================================
-- 4. ROW LEVEL SECURITY
-- =============================================

ALTER TABLE public.user_sessions
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.auth_audit_logs
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.login_attempts
    ENABLE ROW LEVEL SECURITY;


-- =============================================
-- 5. RESTRICT CLIENT ACCESS
-- =============================================

REVOKE ALL ON TABLE public.user_sessions
    FROM PUBLIC, anon, authenticated;

REVOKE ALL ON TABLE public.auth_audit_logs
    FROM PUBLIC, anon, authenticated;

REVOKE ALL ON TABLE public.login_attempts
    FROM PUBLIC, anon, authenticated;


-- =============================================
-- 6. SERVER-SIDE PERMISSIONS
-- =============================================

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
