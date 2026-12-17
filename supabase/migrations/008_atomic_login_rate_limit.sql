BEGIN;

-- SentinelSOC Phase 6.3.6.2
-- Atomic admission control for login attempts.
--
-- A caller must supply an HMAC-SHA256 identifier hash.
-- The application will generate that hash in a later step.

CREATE OR REPLACE FUNCTION public.reserve_login_attempt(
    p_identifier_hash TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_now TIMESTAMPTZ;
    v_count INTEGER;
    v_attempt_id UUID;
BEGIN

    -- Validate the hash format.
    IF p_identifier_hash IS NULL OR
       p_identifier_hash !~ '^[0-9a-f]{64}$'
    THEN
        RAISE EXCEPTION 'Invalid identifier hash';
    END IF;

    -- Serialize concurrent attempts for the same identifier.
    -- Hash collisions only cause additional serialization.
    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            p_identifier_hash, 0
        )
    );

    v_now := pg_catalog.clock_timestamp();

    -- Count attempts in a rolling 15-minute window.
    SELECT COUNT(*)::INTEGER
    INTO v_count
    FROM public.login_attempts
    WHERE identifier_hash = p_identifier_hash
      AND attempted_at > (
          v_now - INTERVAL '15 minutes'
      );

    -- Deny the sixth request in the same window.
    IF v_count >= 5 THEN
        RETURN pg_catalog.jsonb_build_object(
            'allowed', FALSE,
            'reason', 'rate_limited',
            'retryAfterSeconds',
                GREATEST(
                    1,
                    CEIL(
                        EXTRACT(
                            EPOCH FROM (
                                (
                                    SELECT MIN(attempted_at)
                                    FROM public.login_attempts
                                    WHERE identifier_hash =
                                        p_identifier_hash
                                      AND attempted_at > (
                                          v_now -
                                          INTERVAL '15 minutes'
                                      )
                                )
                                + INTERVAL '15 minutes'
                                - v_now
                            )
                        )
                    )
                )::INTEGER
        );
    END IF;

    -- Reserve a slot before password authentication.
    INSERT INTO public.login_attempts (
        identifier_hash,
        successful,
        attempted_at
    )
    VALUES (
        p_identifier_hash,
        FALSE,
        v_now
    )
    RETURNING id INTO v_attempt_id;

    RETURN pg_catalog.jsonb_build_object(
        'allowed', TRUE,
        'attemptId', v_attempt_id
    );

END;
$$;

-- Only the backend service role may execute the function.
REVOKE ALL ON FUNCTION
    public.reserve_login_attempt(TEXT)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
    public.reserve_login_attempt(TEXT)
    TO service_role;

COMMIT;
