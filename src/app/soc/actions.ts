"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  getSessionIdentity,
  revokeSession,
} from "@/lib/auth/session-manager";
import { writeAuthAuditLog } from "@/lib/auth/audit-logger";

export async function logout() {
  const supabase = await createClient();

  const identity = await getSessionIdentity();

  if (identity) {
    await revokeSession(identity, "user_logout");

    try {
      await writeAuthAuditLog({
        eventType: "logout",
        userId: identity.userId,
        sessionId: identity.sessionId,
        details: {
          source: "web_dashboard",
        },
      });
    } catch {
      console.error("Logout audit unavailable");
    }
  }

  const { error } = await supabase.auth.signOut({
    scope: "local",
  });

  if (error) {
    console.error("Logout failed:", error.code);
    throw new Error("Unable to sign out.");
  }

  redirect("/login");
}
