
BEGIN;

-- SentinelSOC: Initial Database Schema

CREATE TABLE public.endpoints (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hostname TEXT NOT NULL,
    operating_system TEXT NOT NULL,
    ip_address INET,
    agent_version TEXT DEFAULT '1.0.0',
    status TEXT NOT NULL DEFAULT 'offline'
        CHECK (status IN ('online', 'offline')),
    last_seen TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.security_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    endpoint_id UUID NOT NULL
        REFERENCES public.endpoints(id)
        ON DELETE RESTRICT,
    event_id INTEGER NOT NULL,
    source TEXT NOT NULL,
    category TEXT NOT NULL,
    message TEXT NOT NULL,
    severity TEXT NOT NULL DEFAULT 'info'
        CHECK (severity IN (
            'critical', 'high', 'medium', 'low', 'info'
        )),
    source_ip INET,
    username TEXT,
    raw_data JSONB DEFAULT '{}'::JSONB,
    event_timestamp TIMESTAMPTZ NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_events_endpoint
ON public.security_events(endpoint_id);

CREATE INDEX idx_events_timestamp
ON public.security_events(event_timestamp DESC);

CREATE INDEX idx_events_severity
ON public.security_events(severity);

CREATE INDEX idx_events_event_id
ON public.security_events(event_id);

ALTER TABLE public.endpoints
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.security_events
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.endpoints
FROM anon, authenticated;

REVOKE ALL ON TABLE public.security_events
FROM anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.endpoints, public.security_events
TO service_role;

COMMIT;

