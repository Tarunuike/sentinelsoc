import "server-only";

import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  hashLoginIdentifier,
} from "@/lib/auth/login-identifier";

const admissionSchema = z.discriminatedUnion(
  "allowed",
  [
    z.object({
      allowed: z.literal(true),
      attemptId: z.string().uuid(),
    }),
    z.object({
      allowed: z.literal(false),
      reason: z.literal("rate_limited"),
      retryAfterSeconds: z.number().int().positive(),
    }),
  ]
);

export type LoginAdmission =
  z.infer<typeof admissionSchema>;

export async function reserveLoginAttempt(
  email: string
): Promise<LoginAdmission> {
  const identifierHash =
    hashLoginIdentifier(email);

  const admin = createAdminClient();

  const { data, error } = await admin.rpc(
    "reserve_login_attempt",
    {
      p_identifier_hash: identifierHash,
    }
  );

  if (error) {
    console.error(
      "Login rate-limit reservation failed:",
      error.code
    );

    throw new Error(
      "Login protection service unavailable."
    );
  }

  const parsed = admissionSchema.safeParse(data);

  if (!parsed.success) {
    console.error(
      "Unexpected login rate-limit response."
    );

    throw new Error(
      "Login protection service unavailable."
    );
  }

  return parsed.data;
}

export async function markLoginAttemptSuccessful(
  attemptId: string
): Promise<void> {
  const parsed = z.string().uuid().safeParse(attemptId);

  if (!parsed.success) {
    throw new Error("Invalid login attempt identifier.");
  }

  const admin = createAdminClient();

  const { data, error } = await admin
    .from("login_attempts")
    .update({
      successful: true,
    })
    .eq("id", parsed.data)
    .eq("successful", false)
    .select("id")
    .single();

  if (error || !data) {
    console.error(
      "Unable to record successful login attempt:",
      error?.code
    );

    throw new Error(
      "Unable to record login attempt result."
    );
  }
}
