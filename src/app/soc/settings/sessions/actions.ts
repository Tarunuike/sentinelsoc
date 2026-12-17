"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  adminRevokeSession,
} from "@/lib/auth/admin-session-manager";

import {
  requireUser,
} from "@/lib/auth/require-user";

const sessionIdSchema = z.string().uuid();

export type AdminSessionActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

export async function revokeAdminSessionAction(
  _previousState: AdminSessionActionState,
  formData: FormData
): Promise<AdminSessionActionState> {
  // Authorize every invocation on the server.
  await requireUser(["admin"]);

  const parsed = sessionIdSchema.safeParse(
    formData.get("sessionId")
  );

  if (!parsed.success) {
    return {
      status: "error",
      message: "Invalid session identifier.",
    };
  }

  try {
    const result = await adminRevokeSession(
      parsed.data
    );

    if (!result.success) {
      const messages = {
        access_denied:
          "Administrative access was denied.",
        current_session:
          "You cannot revoke your current session.",
        session_not_found:
          "The selected session was not found.",
        already_revoked:
          "This session has already been revoked.",
        session_expired:
          "This session has already expired.",
      };

      return {
        status: "error",
        message: messages[result.reason],
      };
    }

    revalidatePath("/soc/settings/sessions");

    return {
      status: "success",
      message: "Session revoked successfully.",
    };
  } catch {
    return {
      status: "error",
      message:
        "Unable to revoke the session. Please try again.",
    };
  }
}
