
BEGIN;

-- ==========================================
-- SentinelSOC: Detection and Incident Schema
-- ==========================================

-- 1. Detection Rules

CREATE TABLE public.detection_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    event_id INTEGER,
    threshold INTEGER NOT NULL DEFAULT 1
        CHECK (threshold > 0),
    time_window_seconds INTEGER NOT NULL DEFAULT 60
        CHECK (time_window_seconds > 0),
    severity TEXT NOT NULL
        CHECK (severity IN (
            'critical', 'high', 'medium', 'low', 'info'
        )),
    mitre_technique TEXT,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Security Alerts

CREATE TABLE public.alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    endpoint_id UUID NOT NULL
        REFERENCES public.endpoints(id),
    rule_id UUID
        REFERENCES public.detection_rules(id),
    title TEXT NOT NULL,
    description TEXT,
    severity TEXT NOT NULL
        CHECK (severity IN (
            'critical', 'high', 'medium', 'low', 'info'
        )),
    status TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN (
            'open', 'investigating',
            'resolved', 'false_positive'
        )),
    mitre_technique TEXT,
    source_ip INET,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

-- 3. Alert and Event Relationships

CREATE TABLE public.alert_events (
    alert_id UUID NOT NULL
        REFERENCES public.alerts(id)
        ON DELETE CASCADE,
    event_id UUID NOT NULL
        REFERENCES public.security_events(id)
        ON DELETE RESTRICT,
    PRIMARY KEY (alert_id, event_id)
);

-- 4. Security Incidents

CREATE TABLE public.incidents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    description TEXT,
    severity TEXT NOT NULL
        CHECK (severity IN (
            'critical', 'high', 'medium', 'low', 'info'
        )),
    status TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN (
            'open', 'investigating', 'contained',
            'resolved', 'closed'
        )),
    assigned_to UUID REFERENCES auth.users(id),
    investigation_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

-- 5. Incident and Alert Relationships

CREATE TABLE public.incident_alerts (
    incident_id UUID NOT NULL
        REFERENCES public.incidents(id)
        ON DELETE CASCADE,
    alert_id UUID NOT NULL
        REFERENCES public.alerts(id)
        ON DELETE RESTRICT,
    PRIMARY KEY (incident_id, alert_id)
);

-- 6. Performance Indexes

CREATE INDEX idx_alerts_severity
ON public.alerts(severity);

CREATE INDEX idx_alerts_status
ON public.alerts(status);

CREATE INDEX idx_alerts_endpoint
ON public.alerts(endpoint_id);

CREATE INDEX idx_alerts_created_at
ON public.alerts(created_at DESC);

CREATE INDEX idx_alert_events_event
ON public.alert_events(event_id);

CREATE INDEX idx_incidents_status
ON public.incidents(status);

CREATE INDEX idx_incident_alerts_alert
ON public.incident_alerts(alert_id);

CREATE INDEX idx_events_detection
ON public.security_events(
    endpoint_id, event_id, event_timestamp DESC
);

-- 7. Enable Row Level Security

ALTER TABLE public.detection_rules
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.alerts
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.alert_events
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.incidents
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.incident_alerts
ENABLE ROW LEVEL SECURITY;

-- 8. Restrict Direct Client Access

REVOKE ALL ON TABLE
    public.detection_rules,
    public.alerts,
    public.alert_events,
    public.incidents,
    public.incident_alerts
FROM anon, authenticated;

-- 9. Trusted Server Permissions

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    public.detection_rules,
    public.alerts,
    public.alert_events,
    public.incidents,
    public.incident_alerts
TO service_role;

COMMIT;

