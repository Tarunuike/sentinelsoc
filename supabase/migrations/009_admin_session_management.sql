BEGIN;

-- ==================================================
-- SentinelSOC: Atomic administrative session revocation
-- ==================================================

CREATE OR REPLACE FUNCTION public.admin_revoke_session(
    p_actor_user_id UUID,
    p_actor_session_id UUID,
    p_target_session_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_now TIMESTAMPTZ;
    v_actor public.user_sessions%ROWTYPE;
    v_target public.user_sessions%ROWTYPE;
BEGIN
    -- Serialize concurrent operations on the actor session.
    SELECT *
    INTO v_actor
    FROM public.user_sessions
    WHERE id = p_actor_session_id
      AND user_id = p_actor_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN pg_catalog.jsonb_build_object(
            'success', FALSE,
            'reason', 'access_denied'
        );
    END IF;

    v_now := pg_catalog.clock_timestamp();

    -- Reject revoked, expired or inactive actor sessions.
    IF v_actor.revoked_at IS NOT NULL
       OR v_now >= v_actor.expires_at
       OR v_now >= (
           v_actor.last_activity_at
           + INTERVAL '15 minutes'
       )
    THEN
        RETURN pg_catalog.jsonb_build_object(
            'success', FALSE,
            'reason', 'access_denied'
        );
    END IF;

    -- The actor must have an active administrator profile.
    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = p_actor_user_id
          AND role = 'admin'
          AND is_active = TRUE
    ) THEN
        RETURN pg_catalog.jsonb_build_object(
            'success', FALSE,
            'reason', 'access_denied'
        );
    END IF;

    -- Prevent accidental revocation of the current session.
    IF p_actor_session_id = p_target_session_id THEN
        RETURN pg_catalog.jsonb_build_object(
            'success', FALSE,
            'reason', 'current_session'
        );
    END IF;

    -- Lock the target so concurrent revocations are consistent.
    SELECT *
    INTO v_target
    FROM public.user_sessions
    WHERE id = p_target_session_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN pg_catalog.jsonb_build_object(
            'success', FALSE,
            'reason', 'session_not_found'
        );
    END IF;

    IF v_target.revoked_at IS NOT NULL THEN
        RETURN pg_catalog.jsonb_build_object(
            'success', FALSE,
            'reason', 'already_revoked'
        );
    END IF;

    IF v_now >= v_target.expires_at
       OR v_now >= (
           v_target.last_activity_at
           + INTERVAL '15 minutes'
       )
    THEN
        RETURN pg_catalog.jsonb_build_object(
            'success', FALSE,
            'reason', 'session_expired'
        );
    END IF;

    UPDATE public.user_sessions
    SET
        revoked_at = v_now,
        revoke_reason = 'admin_revoked'
    WHERE id = p_target_session_id
      AND revoked_at IS NULL;

    -- The audit and revocation are one transaction.
    INSERT INTO public.auth_audit_logs (
        user_id,
        session_id,
        event_type,
        severity,
        details
    )
    VALUES (
        v_target.user_id,
        p_target_session_id,
        'session_revoked',
        'high',
        pg_catalog.jsonb_build_object(
            'reason', 'admin_revoked',
            'actor_user_id', p_actor_user_id::TEXT,
            'source', 'admin_session_management'
        )
    );

    RETURN pg_catalog.jsonb_build_object(
        'success', TRUE,
        'reason', 'revoked'
    );
END;
$$;

-- Restrict execution to the backend service role.
REVOKE ALL ON FUNCTION public.admin_revoke_session(
    UUID, UUID, UUID
)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.admin_revoke_session(
    UUID, UUID, UUID
)
TO service_role;

COMMIT;
