import "server-only";

import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  getSessionIdentity,
  validateSession,
} from "@/lib/auth/session-manager";

export type Role = "admin" | "analyst" | "viewer";

export async function requireUser(
  allowedRoles: Role[] = [
    "admin",
    "analyst",
    "viewer",
  ]
) {
  await connection();

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
  }

  const identity = await getSessionIdentity();

  if (
    !identity ||
    identity.userId !== user.id
  ) {
    redirect("/login?error=access_denied");
  }

  const session = await validateSession(identity);

  if (!session.valid) {
    if (session.reason === "database_error") {
      throw new Error(
        "Session validation service unavailable."
      );
    }

    redirect("/login?error=access_denied");
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, full_name, role, is_active")
    .eq("id", user.id)
    .single();

  if (
    error ||
    !profile ||
    !profile.is_active ||
    !allowedRoles.includes(profile.role as Role)
  ) {
    redirect("/login?error=access_denied");
  }

  return { user, profile, session };
}
