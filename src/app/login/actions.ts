"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  getSessionIdentity,
  registerSession,
} from "@/lib/auth/session-manager";
import { writeAuthAuditLog } from "@/lib/auth/audit-logger";
import { z } from "zod";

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

  const supabase = await createClient();

  const { data, error } =
    await supabase.auth.signInWithPassword({
      email: parsed.data.email,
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

    await supabase.auth.signOut({ scope: "local" });

    redirect("/login?error=access_denied");
  }

  const identity = await getSessionIdentity();

  if (
    !identity ||
    identity.userId !== data.user.id
  ) {
    await supabase.auth.signOut({ scope: "local" });
    redirect("/login?error=access_denied");
  }

  try {
    await registerSession(identity);
  } catch {
    await supabase.auth.signOut({ scope: "local" });
    redirect("/login?error=access_denied");
  }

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
