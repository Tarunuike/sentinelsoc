import "server-only";

import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { SESSION_CONFIG } from "./session-config";

const uuidSchema = z.string().uuid();

export type SessionIdentity = {
  sessionId: string;
  userId: string;
};

export type SessionValidationResult =
  | {
      valid: true;
      expiresAt: string;
      idleExpiresAt: string;
      remainingSeconds: number;
    }
  | {
      valid: false;
      reason:
        | "session_not_found"
        | "session_revoked"
        | "session_expired"
        | "idle_timeout"
        | "database_error";
    };

// ==========================================
// 1. GET VERIFIED SESSION IDENTITY
// ==========================================

export async function getSessionIdentity():
  Promise<SessionIdentity | null> {

  const supabase = await createClient();

  const { data, error } =
    await supabase.auth.getClaims();

  if (error || !data?.claims) {
    return null;
  }

  const sessionId = uuidSchema.safeParse(
    data.claims.session_id
  );

  const userId = uuidSchema.safeParse(
    data.claims.sub
  );

  if (!sessionId.success || !userId.success) {
    return null;
  }

  return {
    sessionId: sessionId.data,
    userId: userId.data,
  };
}

// ==========================================
// 2. REGISTER NEW SESSION
// ==========================================

export async function registerSession(
  identity: SessionIdentity
) {
  const admin = createAdminClient();

  const now = new Date();

  const expiresAt = new Date(
    now.getTime() +
      SESSION_CONFIG.MAX_SESSION_SECONDS * 1000
  );

  const { error } = await admin
    .from("user_sessions")
    .insert({
      id: identity.sessionId,
      user_id: identity.userId,
      created_at: now.toISOString(),
      last_activity_at: now.toISOString(),
      expires_at: expiresAt.toISOString(),
    });

  if (error) {
    console.error(
      "Session registration failed:",
      error.code
    );

    throw new Error("Unable to register session.");
  }

  return {
    sessionId: identity.sessionId,
    expiresAt: expiresAt.toISOString(),
  };
}

// ==========================================
// 3. VALIDATE SESSION
// ==========================================

export async function validateSession(
  identity: SessionIdentity
): Promise<SessionValidationResult> {

  const admin = createAdminClient();

  const { data: session, error } = await admin
    .from("user_sessions")
    .select(
      "id, user_id, last_activity_at, expires_at, revoked_at"
    )
    .eq("id", identity.sessionId)
    .eq("user_id", identity.userId)
    .maybeSingle();

  if (error) {
    console.error(
      "Session validation failed:",
      error.code
    );

    return {
      valid: false,
      reason: "database_error",
    };
  }

  if (!session) {
    return {
      valid: false,
      reason: "session_not_found",
    };
  }

  if (session.revoked_at) {
    return {
      valid: false,
      reason: "session_revoked",
    };
  }

  const now = Date.now();

  const absoluteExpiry = new Date(
    session.expires_at
  ).getTime();

  const idleExpiry =
    new Date(session.last_activity_at).getTime() +
    SESSION_CONFIG.IDLE_TIMEOUT_SECONDS * 1000;

  if (now >= absoluteExpiry) {
    return {
      valid: false,
      reason: "session_expired",
    };
  }

  if (now >= idleExpiry) {
    return {
      valid: false,
      reason: "idle_timeout",
    };
  }

  const remainingSeconds = Math.max(
    0,
    Math.floor(
      (Math.min(absoluteExpiry, idleExpiry) - now)
      / 1000
    )
  );

  return {
    valid: true,
    expiresAt: session.expires_at,
    idleExpiresAt: new Date(idleExpiry).toISOString(),
    remainingSeconds,
  };
}

// ==========================================
// 4. UPDATE USER ACTIVITY
// ==========================================

export async function updateSessionActivity(
  identity: SessionIdentity
): Promise<boolean> {

  const admin = createAdminClient();

  const now = new Date();

  const idleCutoff = new Date(
    now.getTime() -
      SESSION_CONFIG.IDLE_TIMEOUT_SECONDS * 1000
  );

  const { data, error } = await admin
    .from("user_sessions")
    .update({
      last_activity_at: now.toISOString(),
    })
    .eq("id", identity.sessionId)
    .eq("user_id", identity.userId)
    .is("revoked_at", null)
    .gt("expires_at", now.toISOString())
    .gt("last_activity_at", idleCutoff.toISOString())
    .lte("last_activity_at", now.toISOString())
    .select("id")
    .maybeSingle();

  if (error) {
    console.error(
      "Activity update failed:",
      error.code
    );

    return false;
  }

  return Boolean(data);
}

// ==========================================
// 5. REVOKE SESSION
// ==========================================

export async function revokeSession(
  identity: SessionIdentity,
  reason: string
) {
  const admin = createAdminClient();

  const { error } = await admin
    .from("user_sessions")
    .update({
      revoked_at: new Date().toISOString(),
      revoke_reason: reason,
    })
    .eq("id", identity.sessionId)
    .eq("user_id", identity.userId)
    .is("revoked_at", null);

  if (error) {
    console.error(
      "Session revocation failed:",
      error.code
    );

    throw new Error("Unable to revoke session.");
  }
}
