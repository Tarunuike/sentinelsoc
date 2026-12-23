BEGIN;

CREATE OR REPLACE FUNCTION public.record_agent_heartbeat(
    p_token_hash TEXT,
    p_agent_version TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_endpoint_id UUID;
    v_endpoint public.endpoints%ROWTYPE;
    v_credential public.agent_credentials%ROWTYPE;
    v_now TIMESTAMPTZ;
    v_retry_after INTEGER;

BEGIN

    -- 1. Validate the credential hash format.

    IF p_token_hash IS NULL
       OR length(p_token_hash) <> 64
       OR p_token_hash !~ '^[0-9a-f]{64}$'
    THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'reason', 'invalid_credentials'
        );
    END IF;

    -- 2. Validate the reported agent version.

    IF p_agent_version IS NULL
       OR length(p_agent_version) > 64
       OR p_agent_version !~ '^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}$'
    THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'reason', 'invalid_agent_version'
        );
    END IF;

    -- 3. Identify the endpoint from its credential.

    SELECT endpoint_id
    INTO v_endpoint_id
    FROM public.agent_credentials
    WHERE token_hash = p_token_hash;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'reason', 'invalid_credentials'
        );
    END IF;

    -- 4. Lock endpoint before acquiring credential lock.

    SELECT *
    INTO v_endpoint
    FROM public.endpoints
    WHERE id = v_endpoint_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'reason', 'invalid_credentials'
        );
    END IF;

    -- 5. Lock and revalidate credential.

    SELECT *
    INTO v_credential
    FROM public.agent_credentials
    WHERE endpoint_id = v_endpoint_id
      AND token_hash = p_token_hash
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'reason', 'invalid_credentials'
        );
    END IF;

    v_now := clock_timestamp();

    -- 6. Reject revoked and expired credentials.

    IF v_credential.revoked_at IS NOT NULL
       OR v_credential.expires_at <= v_now
    THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'reason', 'invalid_credentials'
        );
    END IF;

    -- 7. Reject disabled endpoints.

    IF v_endpoint.is_active IS NOT TRUE THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'reason', 'endpoint_disabled'
        );
    END IF;

    -- 8. Prevent excessive heartbeat writes.

    IF v_endpoint.last_seen IS NOT NULL
       AND v_endpoint.last_seen <= v_now
       AND v_endpoint.last_seen >
           v_now - INTERVAL '10 seconds'
    THEN

        v_retry_after := GREATEST(
            1,
            CEIL(
                EXTRACT(
                    EPOCH FROM (
                        v_endpoint.last_seen
                        + INTERVAL '10 seconds'
                        - v_now
                    )
                )
            )::INTEGER
        );

        RETURN jsonb_build_object(
            'success', FALSE,
            'reason', 'rate_limited',
            'retryAfterSeconds', v_retry_after
        );

    END IF;

    -- 9. Record authenticated heartbeat.

    UPDATE public.endpoints
    SET last_seen = v_now,
        status = 'online',
        agent_version = p_agent_version,
        updated_at = v_now
    WHERE id = v_endpoint_id;

    -- 10. Update credential usage metadata.

    UPDATE public.agent_credentials
    SET last_used_at = v_now
    WHERE id = v_credential.id;

    -- 11. Return heartbeat acknowledgement.

    RETURN jsonb_build_object(
        'success', TRUE,
        'endpointId', v_endpoint_id,
        'lastSeen', v_now,
        'heartbeatIntervalSeconds', 30
    );

END;
$$;

-- Restrict execution to trusted backend operations.

REVOKE ALL ON FUNCTION public.record_agent_heartbeat(
    TEXT, TEXT
)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.record_agent_heartbeat(
    TEXT, TEXT
)
TO service_role;

COMMIT;
