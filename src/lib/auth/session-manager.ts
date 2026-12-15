import "server-only";

import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const uuidSchema = z.string().uuid();

export type SessionIdentity = {
  sessionId: string;
  userId: string;
};

const validationSchema = z.discriminatedUnion("valid", [
  z.object({
    valid: z.literal(true),
    expiresAt: z.string(),
    idleExpiresAt: z.string(),
    remainingSeconds: z.number().nonnegative(),
  }),
  z.object({
    valid: z.literal(false),
    reason: z.enum([
      "session_not_found",
      "session_revoked",
      "session_expired",
      "idle_timeout",
      "access_denied",
      "database_error",
    ]),
  }),
]);

export type SessionValidationResult =
  z.infer<typeof validationSchema>;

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

export async function registerSession(
  identity: SessionIdentity
) {
  const admin = createAdminClient();

  const { data, error } = await admin
    .from("user_sessions")
    .insert({
      id: identity.sessionId,
      user_id: identity.userId,
    })
    .select("id, expires_at")
    .single();

  if (error || !data) {
    console.error(
      "Session registration failed:",
      error?.code
    );

    throw new Error(
      "Unable to register session."
    );
  }

  return {
    sessionId: data.id,
    expiresAt: data.expires_at,
  };
}

export async function validateSession(
  identity: SessionIdentity,
  touch = false
): Promise<SessionValidationResult> {
  try {
    const admin = createAdminClient();

    const { data, error } = await admin.rpc(
      "check_user_session",
      {
        p_session_id: identity.sessionId,
        p_user_id: identity.userId,
        p_touch: touch,
      }
    );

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

    const parsed =
      validationSchema.safeParse(data);

    if (!parsed.success) {
      return {
        valid: false,
        reason: "database_error",
      };
    }

    return parsed.data;
  } catch {
    return {
      valid: false,
      reason: "database_error",
    };
  }
}

export async function updateSessionActivity(
  identity: SessionIdentity
): Promise<boolean> {
  const result = await validateSession(
    identity,
    true
  );

  return result.valid;
}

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

    throw new Error(
      "Unable to revoke session."
    );
  }
}
