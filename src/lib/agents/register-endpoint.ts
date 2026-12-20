import "server-only";

import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { getSessionIdentity } from "@/lib/auth/session-manager";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateAgentToken } from "@/lib/agents/agent-token";

const endpointInputSchema = z.object({
  hostname: z
    .string()
    .trim()
    .min(1)
    .max(63)
    .regex(
      /^[A-Za-z0-9][A-Za-z0-9.-]*$/,
      "Invalid hostname format."
    ),

  operatingSystem: z
    .string()
    .trim()
    .min(1)
    .max(100),
});

const registrationResponseSchema =
  z.discriminatedUnion("success", [
    z.object({
      success: z.literal(true),
      endpointId: z.string().uuid(),
      credentialId: z.string().uuid(),
      expiresAt: z.string().datetime({
        offset: true,
      }),
    }),

    z.object({
      success: z.literal(false),
      reason: z.enum([
        "access_denied",
        "invalid_endpoint",
        "invalid_credential",
      ]),
    }),
  ]);

export type RegisterEndpointInput = z.input<
  typeof endpointInputSchema
>;

export type RegisterEndpointResult = {
  endpointId: string;
  credentialId: string;
  hostname: string;
  operatingSystem: string;
  token: string;
  expiresAt: string;
};

/**
 * Register one endpoint using an authenticated
 * administrator session.
 *
 * Never accept user IDs or session IDs
 * as client-controlled input.
 */
export async function registerEndpoint(
  input: RegisterEndpointInput
): Promise<RegisterEndpointResult> {
  const parsed = endpointInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error("Invalid endpoint information.");
  }

  const { user } = await requireUser(["admin"]);

  const identity = await getSessionIdentity();

  if (
    !identity ||
    identity.userId !== user.id
  ) {
    throw new Error("Administrator session invalid.");
  }

  const credential = generateAgentToken();

  const admin = createAdminClient();

  const { data, error } = await admin.rpc(
    "register_endpoint",
    {
      p_actor_user_id: identity.userId,
      p_actor_session_id: identity.sessionId,
      p_hostname: parsed.data.hostname,
      p_operating_system: parsed.data.operatingSystem,
      p_token_hash: credential.tokenHash,
      p_token_prefix: credential.tokenPrefix,
    }
  );

  if (error) {
    console.error(
      "Endpoint registration database error:",
      error.code
    );

    throw new Error("Endpoint registration failed.");
  }

  const result =
    registrationResponseSchema.safeParse(data);

  if (!result.success) {
    throw new Error(
      "Unexpected endpoint registration response."
    );
  }

  if (!result.data.success) {
    throw new Error(
      "Endpoint registration was not authorized or valid."
    );
  }

  return {
    endpointId: result.data.endpointId,
    credentialId: result.data.credentialId,
    hostname: parsed.data.hostname,
    operatingSystem: parsed.data.operatingSystem,
    token: credential.token,
    expiresAt: result.data.expiresAt,
  };
}
