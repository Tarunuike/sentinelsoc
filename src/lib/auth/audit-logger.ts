import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

export type AuthAuditEventType =
  | "login_success"
  | "login_failed"
  | "logout"
  | "session_expired"
  | "session_revoked"
  | "access_denied"
  | "rate_limit_exceeded";

export type AuthAuditSeverity =
  | "info"
  | "low"
  | "medium"
  | "high"
  | "critical";

export type AuthAuditDetails = {
  reason?: string;
  method?: string;
  source?: string;
};

export type AuthAuditInput = {
  eventType: AuthAuditEventType;
  userId?: string | null;
  sessionId?: string | null;
  severity?: AuthAuditSeverity;
  details?: AuthAuditDetails;
};

const DEFAULT_SEVERITY: Record<
  AuthAuditEventType,
  AuthAuditSeverity
> = {
  login_success: "info",
  login_failed: "medium",
  logout: "info",
  session_expired: "low",
  session_revoked: "medium",
  access_denied: "medium",
  rate_limit_exceeded: "high",
};

export async function writeAuthAuditLog(
  input: AuthAuditInput
): Promise<void> {
  const admin = createAdminClient();

  const { error } = await admin
    .from("auth_audit_logs")
    .insert({
      event_type: input.eventType,
      user_id: input.userId ?? null,
      session_id: input.sessionId ?? null,
      severity:
        input.severity ??
        DEFAULT_SEVERITY[input.eventType],
      details: input.details ?? {},
    });

  if (error) {
    console.error(
      "Authentication audit insert failed:",
      error.code
    );

    throw new Error(
      "Unable to record authentication audit event."
    );
  }
}
