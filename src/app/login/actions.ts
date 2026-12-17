"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import {
  getSessionIdentity,
  registerSession,
} from "@/lib/auth/session-manager";
import {
  writeAuthAuditLog,
} from "@/lib/auth/audit-logger";
import {
  normalizeLoginEmail,
} from "@/lib/auth/login-identifier";
import {
  reserveLoginAttempt,
  markLoginAttemptSuccessful,
} from "@/lib/auth/login-rate-limiter";

const loginSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(1024),
});

async function logEventSafely(
  input: Parameters<typeof writeAuthAuditLog>[0]
) {
  try {
    await writeAuthAuditLog(input);
  } catch {
    console.error("Authentication audit unavailable");
  }
}

export async function login(formData: FormData) {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    redirect("/login?error=invalid_input");
  }

  const email = normalizeLoginEmail(
    parsed.data.email
  );

  // STEP 1: Reserve an attempt before authentication.
  let admission;

  try {
    admission = await reserveLoginAttempt(email);
  } catch {
    // Fail closed if the protection service is unavailable.
    redirect("/login?error=service_unavailable");
  }

  // STEP 2: Block requests over the configured threshold.
  if (!admission.allowed) {
    await logEventSafely({
      eventType: "rate_limit_exceeded",
      severity: "high",
      details: {
        reason: "too_many_login_attempts",
        source: "web_login",
      },
    });

    redirect("/login?error=rate_limited");
  }

  // STEP 3: Perform password authentication.
  const supabase = await createClient();

  const { data, error } =
    await supabase.auth.signInWithPassword({
      email,
      password: parsed.data.password,
    });

  if (error || !data.user) {
    await logEventSafely({
      eventType: "login_failed",
      details: {
        reason: "invalid_credentials",
        source: "web_login",
      },
    });

    redirect("/login?error=invalid_credentials");
  }

  // STEP 4: Record successful password authentication.
  try {
    await markLoginAttemptSuccessful(
      admission.attemptId
    );
  } catch {
    await supabase.auth.signOut({
      scope: "local",
    });

    redirect("/login?error=service_unavailable");
  }

  // STEP 5: Verify access to SentinelSOC.
  const { data: profile, error: profileError } =
    await supabase
      .from("profiles")
      .select("role, is_active")
      .eq("id", data.user.id)
      .single();

  if (
    profileError ||
    !profile ||
    !profile.is_active ||
    !["admin", "analyst", "viewer"].includes(profile.role)
  ) {
    await logEventSafely({
      eventType: "access_denied",
      userId: data.user.id,
      details: {
        reason: "profile_inactive_or_missing",
        source: "web_login",
      },
    });

    await supabase.auth.signOut({
      scope: "local",
    });

    redirect("/login?error=access_denied");
  }

  // STEP 6: Obtain the verified Supabase session.
  const identity = await getSessionIdentity();

  if (
    !identity ||
    identity.userId !== data.user.id
  ) {
    await supabase.auth.signOut({
      scope: "local",
    });

    redirect("/login?error=access_denied");
  }

  // STEP 7: Register the database-backed SOC session.
  try {
    await registerSession(identity);
  } catch {
    await supabase.auth.signOut({
      scope: "local",
    });

    redirect("/login?error=access_denied");
  }

  // STEP 8: Write the authentication audit event.
  await logEventSafely({
    eventType: "login_success",
    userId: identity.userId,
    sessionId: identity.sessionId,
    details: {
      method: "password",
      source: "web_login",
    },
  });

  redirect("/soc");
}
