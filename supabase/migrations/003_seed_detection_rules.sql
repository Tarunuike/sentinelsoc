
INSERT INTO public.detection_rules (
    rule_code,
    name,
    description,
    event_id,
    threshold,
    time_window_seconds,
    severity,
    mitre_technique
)
VALUES
(
    'WIN-001',
    'Repeated Failed Login Attempts',
    'Detect five failed Windows logins within 60 seconds',
    4625, 5, 60, 'high', 'T1110'
),
(
    'WIN-002',
    'Windows Security Log Cleared',
    'Detect clearing of the Windows Security audit log',
    1102, 1, 60, 'high', 'T1070.001'
),
(
    'WIN-003',
    'New Local User Account',
    'Detect creation of a Windows user account',
    4720, 1, 60, 'medium', 'T1136.001'
),
(
    'WIN-004',
    'User Added to Local Security Group',
    'Detect changes to local security group membership',
    4732, 1, 60, 'medium', 'T1098'
),
(
    'WIN-005',
    'Windows Service Installed',
    'Detect installation of a Windows service',
    4697, 1, 60, 'medium', 'T1543.003'
)
ON CONFLICT (rule_code) DO NOTHING;

