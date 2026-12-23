BEGIN;

-- Introduce endpoint lifecycle versioning.

ALTER TABLE public.endpoints
ADD COLUMN management_version INTEGER
NOT NULL DEFAULT 0
CHECK (management_version >= 0);

-- Remove the previous unversioned RPC.

DROP FUNCTION public.manage_endpoint(
    UUID, UUID, UUID, TEXT, TEXT, TEXT
);

CREATE OR REPLACE FUNCTION public.manage_endpoint(
    p_actor_user_id UUID,
    p_actor_session_id UUID,
    p_endpoint_id UUID,
    p_action TEXT,
    p_expected_version INTEGER,
    p_token_hash TEXT DEFAULT NULL,
    p_token_prefix TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_session JSONB;
    v_endpoint public.endpoints%ROWTYPE;
    v_credential_id UUID;
    v_expires_at TIMESTAMPTZ;
    v_audit_action TEXT;
    v_revoked_count INTEGER := 0;
    v_now TIMESTAMPTZ;
BEGIN

    -- Validate the current administrator session.

    v_session := public.check_user_session(
        p_actor_session_id,
        p_actor_user_id,
        FALSE
    );

    IF (v_session->>'valid') IS DISTINCT FROM 'true'
    THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'reason', 'access_denied'
        );
    END IF;

    -- Lock the administrator profile and verify role.

    PERFORM 1
    FROM public.profiles
    WHERE id = p_actor_user_id
      AND role = 'admin'
      AND is_active = TRUE
    FOR SHARE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'reason', 'access_denied'
        );
    END IF;

    -- Validate requested operation.

    IF p_action IS NULL OR p_action NOT IN (
        'rotate_token',
        'disable',
        'enable',
        'delete'
    ) THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'reason', 'invalid_action'
        );
    END IF;

    -- Lock the endpoint to serialize operations.

    SELECT *
    INTO v_endpoint
    FROM public.endpoints
    WHERE id = p_endpoint_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'reason', 'endpoint_not_found'
        );
    END IF;

    -- Recheck session after acquiring endpoint lock.

    v_session := public.check_user_session(
        p_actor_session_id,
        p_actor_user_id,
        FALSE
    );

    IF (v_session->>'valid') IS DISTINCT FROM 'true'
    THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'reason', 'access_denied'
        );
    END IF;

    -- Reject stale management requests.
    IF p_expected_version IS DISTINCT FROM
       v_endpoint.management_version
    THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'reason', 'stale_endpoint'
        );
    END IF;

    v_now := clock_timestamp();


    -- ======================================
    -- Operation A: Rotate agent token
    -- ======================================

    IF p_action = 'rotate_token' THEN

        IF NOT v_endpoint.is_active THEN
            RETURN jsonb_build_object(
                'success', FALSE,
                'reason', 'endpoint_disabled'
            );
        END IF;

        IF p_token_hash IS NULL
           OR p_token_hash !~ '^[0-9a-f]{64}$'
           OR p_token_prefix IS NULL
           OR p_token_prefix !~ '^ssoc_[0-9a-f]{8}$'
        THEN
            RETURN jsonb_build_object(
                'success', FALSE,
                'reason', 'invalid_credential'
            );
        END IF;

        -- Revoke all previous credentials.

        UPDATE public.agent_credentials
        SET revoked_at = v_now,
            revoke_reason = 'token_rotated'
        WHERE endpoint_id = p_endpoint_id
          AND revoked_at IS NULL;

        GET DIAGNOSTICS v_revoked_count = ROW_COUNT;

        -- Issue a replacement credential.

        INSERT INTO public.agent_credentials (
            endpoint_id,
            token_hash,
            token_prefix,
            created_by,
            created_at,
            expires_at
        )
        VALUES (
            p_endpoint_id,
            p_token_hash,
            p_token_prefix,
            p_actor_user_id,
            v_now,
            v_now + INTERVAL '90 days'
        )
        RETURNING id, expires_at
        INTO v_credential_id, v_expires_at;

        UPDATE public.endpoints
        SET status = 'offline',
            last_seen = NULL,
            updated_at = v_now,
            management_version = management_version + 1
        WHERE id = p_endpoint_id;

        v_audit_action := 'token_rotated';


    -- ======================================
    -- Operation B: Disable endpoint
    -- ======================================

    ELSIF p_action = 'disable' THEN

        IF NOT v_endpoint.is_active THEN
            RETURN jsonb_build_object(
                'success', FALSE,
                'reason', 'already_disabled'
            );
        END IF;

        UPDATE public.endpoints
        SET is_active = FALSE,
            status = 'offline',
            updated_at = v_now,
            management_version = management_version + 1
        WHERE id = p_endpoint_id;

        v_audit_action := 'endpoint_disabled';


    -- ======================================
    -- Operation C: Enable endpoint
    -- ======================================

    ELSIF p_action = 'enable' THEN

        IF v_endpoint.is_active THEN
            RETURN jsonb_build_object(
                'success', FALSE,
                'reason', 'already_enabled'
            );
        END IF;

        UPDATE public.endpoints
        SET is_active = TRUE,
            status = 'offline',
            last_seen = NULL,
            updated_at = v_now,
            management_version = management_version + 1
        WHERE id = p_endpoint_id;

        v_audit_action := 'endpoint_enabled';


    -- ======================================
    -- Operation D: Delete unused endpoint
    -- ======================================

    ELSIF p_action = 'delete' THEN

        -- Require disabling before deletion.

        IF v_endpoint.is_active THEN
            RETURN jsonb_build_object(
                'success', FALSE,
                'reason', 'disable_before_delete'
            );
        END IF;

        -- Protect historical security evidence.

        IF EXISTS (
            SELECT 1
            FROM public.security_events
            WHERE endpoint_id = p_endpoint_id
        ) OR EXISTS (
            SELECT 1
            FROM public.alerts
            WHERE endpoint_id = p_endpoint_id
        ) THEN
            RETURN jsonb_build_object(
                'success', FALSE,
                'reason', 'historical_data_exists'
            );
        END IF;

        DELETE FROM public.endpoints
        WHERE id = p_endpoint_id;

        v_audit_action := 'endpoint_deleted';

    END IF;


    -- 3. Record administrative operation.

    INSERT INTO public.endpoint_audit_logs (
        endpoint_id,
        hostname,
        actor_user_id,
        action,
        details
    )
    VALUES (
        p_endpoint_id,
        v_endpoint.hostname,
        p_actor_user_id,
        v_audit_action,
        jsonb_build_object(
            'credential_id', v_credential_id,
            'revoked_credentials', v_revoked_count
        )
    );

    -- 4. Return operation result.

    RETURN jsonb_build_object(
        'success', TRUE,
        'action', p_action,
        'endpointId', p_endpoint_id,
        'credentialId', v_credential_id,
        'expiresAt', v_expires_at
    );

END;
$$;

-- Restrict the new RPC to trusted backend operations.

REVOKE ALL ON FUNCTION public.manage_endpoint(
    UUID, UUID, UUID, TEXT, INTEGER, TEXT, TEXT
)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.manage_endpoint(
    UUID, UUID, UUID, TEXT, INTEGER, TEXT, TEXT
)
TO service_role;

COMMIT;
