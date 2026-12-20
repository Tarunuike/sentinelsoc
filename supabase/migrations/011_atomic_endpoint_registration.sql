BEGIN;

CREATE OR REPLACE FUNCTION public.register_endpoint(
    p_actor_user_id UUID,
    p_actor_session_id UUID,
    p_hostname TEXT,
    p_operating_system TEXT,
    p_token_hash TEXT,
    p_token_prefix TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_endpoint_id UUID;
    v_credential_id UUID;
    v_expires_at TIMESTAMPTZ;
    v_session JSONB;
BEGIN

    -- Validate the administrator's current session.

    v_session := public.check_user_session(
        p_actor_session_id,
        p_actor_user_id,
        FALSE
    );

    IF (v_session->>'valid') IS DISTINCT FROM 'true'
    THEN
        RETURN pg_catalog.jsonb_build_object(
            'success', FALSE,
            'reason', 'access_denied'
        );
    END IF;

    -- Enforce administrator authorization.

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

    -- Validate endpoint information.

    IF p_hostname IS NULL
       OR p_hostname !~ '^[A-Za-z0-9][A-Za-z0-9.-]{0,62}$'
       OR p_operating_system IS NULL
       OR pg_catalog.length(
           pg_catalog.btrim(p_operating_system)
       ) NOT BETWEEN 1 AND 100
    THEN
        RETURN pg_catalog.jsonb_build_object(
            'success', FALSE,
            'reason', 'invalid_endpoint'
        );
    END IF;

    -- Validate credential format.

    IF p_token_hash IS NULL
       OR p_token_hash !~ '^[0-9a-f]{64}$'
       OR p_token_prefix IS NULL
       OR p_token_prefix !~ '^ssoc_[0-9a-f]{8}$'
    THEN
        RETURN pg_catalog.jsonb_build_object(
            'success', FALSE,
            'reason', 'invalid_credential'
        );
    END IF;

    -- Register endpoint.

    INSERT INTO public.endpoints (
        hostname,
        operating_system,
        status,
        is_active,
        registered_by
    )
    VALUES (
        p_hostname,
        pg_catalog.btrim(p_operating_system),
        'offline',
        TRUE,
        p_actor_user_id
    )
    RETURNING id INTO v_endpoint_id;

    -- Store only the credential hash.

    INSERT INTO public.agent_credentials (
        endpoint_id,
        token_hash,
        token_prefix,
        created_by
    )
    VALUES (
        v_endpoint_id,
        p_token_hash,
        p_token_prefix,
        p_actor_user_id
    )
    RETURNING id, expires_at
    INTO v_credential_id, v_expires_at;

    RETURN pg_catalog.jsonb_build_object(
        'success', TRUE,
        'endpointId', v_endpoint_id,
        'credentialId', v_credential_id,
        'expiresAt', v_expires_at
    );

END;
$$;

-- Prevent direct browser execution.

REVOKE ALL ON FUNCTION public.register_endpoint(
    UUID, UUID, TEXT, TEXT, TEXT, TEXT
)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.register_endpoint(
    UUID, UUID, TEXT, TEXT, TEXT, TEXT
)
TO service_role;

COMMIT;
