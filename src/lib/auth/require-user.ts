
import "server-only";

import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "admin" | "analyst" | "viewer";

export async function requireUser(
  allowedRoles: Role[] = [
    "admin",
    "analyst",
    "viewer",
  ]
) {
  // Authentication must execute at request time.
  await connection();

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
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

  return { user, profile };
}
