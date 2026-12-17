import "server-only";

import { z } from "zod";

import { createAdminClient } from "@/lib/supabase/admin";

import { requireUser } from "@/lib/auth/require-user";

import {
  getSessionIdentity,
} from "@/lib/auth/session-manager";

import {
  SESSION_CONFIG,
} from "@/lib/auth/session-config";

export type SessionStatus =
  | "active"
  | "expired"
  | "revoked";

const revocationSchema = z.discriminatedUnion(
  "success",
  [
    z.object({
      success: z.literal(true),
      reason: z.literal("revoked"),
    }),

    z.object({
      success: z.literal(false),
      reason: z.enum([
        "access_denied",
        "current_session",
        "session_not_found",
        "already_revoked",
        "session_expired",
      ]),
    }),
  ]
);

export type RevocationResult =
  z.infer<typeof revocationSchema>;

async function requireAdminIdentity() {
  const { user } = await requireUser(["admin"]);

  const identity = await getSessionIdentity();

  if (!identity || identity.userId !== user.id) {
    throw new Error("Administrative access denied.");
  }

  return identity;
}

export async function listAdminSessions() {
  const identity = await requireAdminIdentity();

  const admin = createAdminClient();

  const { data, error } = await admin
    .from("user_sessions")
    .select(`
      id,
      user_id,
      created_at,
      last_activity_at,
      expires_at,
      revoked_at,
      revoke_reason,
      profiles!inner (
        full_name,
        role,
        is_active
      )
    `)
    .order("created_at", {
      ascending: false,
    })
    .limit(100);

  if (error) {
    console.error(
      "Unable to list sessions:",
      error.code
    );

    throw new Error(
      "Session management service unavailable."
    );
  }

  const now = Date.now();

  return (data ?? []).map((session) => {
    const idleExpiry =
      new Date(
        session.last_activity_at
      ).getTime() +
      SESSION_CONFIG.IDLE_TIMEOUT_SECONDS * 1000;

    const hardExpiry =
      new Date(session.expires_at).getTime();

    let status: SessionStatus = "active";

    if (session.revoked_at) {
      status = [
        "idle_timeout",
        "session_expired",
      ].includes(session.revoke_reason ?? "")
        ? "expired"
        : "revoked";
    } else if (
      now >= idleExpiry ||
      now >= hardExpiry
    ) {
      status = "expired";
    }

    const profile = Array.isArray(session.profiles)
      ? session.profiles[0]
      : session.profiles;

    return {
      id: session.id,
      userId: session.user_id,
      fullName: profile?.full_name ?? "Unknown user",
      role: profile?.role ?? "unknown",
      isUserActive: profile?.is_active ?? false,
      createdAt: session.created_at,
      lastActivityAt: session.last_activity_at,
      expiresAt: session.expires_at,
      revokedAt: session.revoked_at,
      revokeReason: session.revoke_reason,
      status,
      isCurrentSession:
        session.id === identity.sessionId,
    };
  });
}

export async function adminRevokeSession(
  targetSessionId: string
): Promise<RevocationResult> {
  const identity = await requireAdminIdentity();

  const target = z.string().uuid().safeParse(
    targetSessionId
  );

  if (!target.success) {
    throw new Error("Invalid session identifier.");
  }

  if (target.data === identity.sessionId) {
    return {
      success: false,
      reason: "current_session",
    };
  }

  const admin = createAdminClient();

  const { data, error } = await admin.rpc(
    "admin_revoke_session",
    {
      p_actor_user_id: identity.userId,
      p_actor_session_id: identity.sessionId,
      p_target_session_id: target.data,
    }
  );

  if (error) {
    console.error(
      "Administrative revocation failed:",
      error.code
    );

    throw new Error(
      "Unable to revoke session."
    );
  }

  const parsed = revocationSchema.safeParse(data);

  if (!parsed.success) {
    throw new Error(
      "Unexpected revocation response."
    );
  }

  return parsed.data;
}
