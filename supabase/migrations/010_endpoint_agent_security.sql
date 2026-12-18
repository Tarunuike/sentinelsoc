BEGIN;

-- Extend existing endpoint records.

ALTER TABLE public.endpoints
ADD COLUMN IF NOT EXISTS is_active BOOLEAN
NOT NULL DEFAULT TRUE;

ALTER TABLE public.endpoints
ADD COLUMN IF NOT EXISTS registered_by UUID
REFERENCES public.profiles(id)
ON DELETE SET NULL;

ALTER TABLE public.endpoints
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ
NOT NULL DEFAULT NOW();

-- Individual endpoint authentication credentials.

CREATE TABLE public.agent_credentials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    endpoint_id UUID NOT NULL
        REFERENCES public.endpoints(id)
        ON DELETE CASCADE,

    token_hash TEXT NOT NULL UNIQUE
        CHECK (token_hash ~ '^[0-9a-f]{64}$'),

    token_prefix TEXT NOT NULL,

    created_by UUID
        REFERENCES public.profiles(id)
        ON DELETE SET NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    expires_at TIMESTAMPTZ NOT NULL
        DEFAULT (NOW() + INTERVAL '90 days'),

    last_used_at TIMESTAMPTZ,

    revoked_at TIMESTAMPTZ,

    revoke_reason TEXT,

    CONSTRAINT valid_credential_expiration
        CHECK (expires_at > created_at)
);

-- Credential lookup indexes.

CREATE INDEX idx_agent_credentials_endpoint
ON public.agent_credentials(endpoint_id);

CREATE INDEX idx_agent_credentials_expiration
ON public.agent_credentials(expires_at);

CREATE INDEX idx_agent_credentials_active
ON public.agent_credentials(endpoint_id)
WHERE revoked_at IS NULL;

-- Endpoint monitoring indexes.

CREATE INDEX idx_endpoints_last_seen
ON public.endpoints(last_seen DESC);

-- Enable Row Level Security.

ALTER TABLE public.agent_credentials
ENABLE ROW LEVEL SECURITY;

-- Block direct browser access.

REVOKE ALL ON TABLE public.agent_credentials
FROM PUBLIC, anon, authenticated, service_role;

-- Allow trusted server-side operations only.

GRANT SELECT, INSERT, UPDATE
ON TABLE public.agent_credentials
TO service_role;

COMMIT;
