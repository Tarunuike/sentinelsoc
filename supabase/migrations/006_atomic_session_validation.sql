BEGIN;

CREATE OR REPLACE FUNCTION public.check_user_session(
    p_session_id UUID,
    p_user_id UUID,
    p_touch BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_session public.user_sessions%ROWTYPE;
    v_now TIMESTAMPTZ;
    v_idle_expiry TIMESTAMPTZ;
    v_reason TEXT;
BEGIN
    SELECT *
    INTO v_session
    FROM public.user_sessions
    WHERE id = p_session_id
      AND user_id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'valid', FALSE,
            'reason', 'session_not_found'
        );
    END IF;

    v_now := clock_timestamp();

    IF v_session.revoked_at IS NOT NULL THEN
        RETURN jsonb_build_object(
            'valid', FALSE,
            'reason', 'session_revoked'
        );
    END IF;

    v_idle_expiry :=
        v_session.last_activity_at
        + INTERVAL '15 minutes';

    IF v_now >= v_session.expires_at THEN
        v_reason := 'session_expired';
    ELSIF v_now >= v_idle_expiry THEN
        v_reason := 'idle_timeout';
    END IF;

    IF v_reason IS NOT NULL THEN
        UPDATE public.user_sessions
        SET revoked_at = v_now,
            revoke_reason = v_reason
        WHERE id = p_session_id;

        INSERT INTO public.auth_audit_logs (
            user_id,
            session_id,
            event_type,
            severity,
            details
        )
        VALUES (
            p_user_id,
            p_session_id,
            'session_expired',
            'low',
            jsonb_build_object(
                'reason', v_reason
            )
        );

        RETURN jsonb_build_object(
            'valid', FALSE,
            'reason', v_reason
        );
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = p_user_id
          AND is_active = TRUE
    ) THEN
        RETURN jsonb_build_object(
            'valid', FALSE,
            'reason', 'access_denied'
        );
    END IF;

    IF p_touch
       AND v_session.last_activity_at
           <= v_now - INTERVAL '30 seconds'
    THEN
        UPDATE public.user_sessions
        SET last_activity_at = v_now
        WHERE id = p_session_id;

        v_idle_expiry :=
            v_now + INTERVAL '15 minutes';
    END IF;

    RETURN jsonb_build_object(
        'valid', TRUE,
        'expiresAt', v_session.expires_at,
        'idleExpiresAt', v_idle_expiry,
        'remainingSeconds',
        GREATEST(
            0,
            FLOOR(
                EXTRACT(
                    EPOCH FROM (
                        LEAST(
                            v_session.expires_at,
                            v_idle_expiry
                        ) - v_now
                    )
                )
            )
        )
    );
END;
$$;

REVOKE ALL ON FUNCTION public.check_user_session(
    UUID, UUID, BOOLEAN
)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.check_user_session(
    UUID, UUID, BOOLEAN
)
TO service_role;

COMMIT;
