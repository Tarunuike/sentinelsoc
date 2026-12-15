
"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";

const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(1024),
});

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
    await supabase.auth.signOut();

    redirect("/login?error=access_denied");
  }

  redirect("/soc");
}

