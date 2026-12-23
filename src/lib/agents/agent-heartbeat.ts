import "server-only";

import { z } from "zod";

import {
  extractAgentToken,
  hashAgentToken,
} from "@/lib/agents/agent-token";

import { createAdminClient } from "@/lib/supabase/admin";

// Validate agent version input.

export const agentVersionSchema = z.string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}$/);

// Successful database response.

const successSchema = z.object({
  success: z.literal(true),
  endpointId: z.string().uuid(),
  lastSeen: z.iso.datetime({
    offset: true,
  }),
  heartbeatIntervalSeconds: z.literal(30),
});

// Authentication failure response.

const failureSchema = z.object({
  success: z.literal(false),
  reason: z.enum([
    "invalid_credentials",
    "invalid_agent_version",
    "endpoint_disabled",
  ]),
});

// Rate limiting response.

const rateLimitSchema = z.object({
  success: z.literal(false),
  reason: z.literal("rate_limited"),
  retryAfterSeconds: z.number()
    .int()
    .min(1)
    .max(10),
});

// Validate all possible database responses.

const heartbeatResponseSchema = z.union([
  successSchema,
  failureSchema,
  rateLimitSchema,
]);

export type AgentHeartbeatResult =
  | z.infer<typeof heartbeatResponseSchema>
  | {
      success: false;
      reason: "database_error";
    };

// Authenticate agent and record heartbeat.

export async function recordAgentHeartbeat(
  authorization: string | null,
  agentVersion: unknown
): Promise<AgentHeartbeatResult> {

  // 1. Extract and validate the Bearer token.

  const token = extractAgentToken(authorization);

  if (!token) {
    return {
      success: false,
      reason: "invalid_credentials",
    };
  }

  // 2. Validate the reported agent version.

  const parsedVersion =
    agentVersionSchema.safeParse(agentVersion);

  if (!parsedVersion.success) {
    return {
      success: false,
      reason: "invalid_agent_version",
    };
  }

  try {

    // 3. Hash token before database lookup.

    const tokenHash = hashAgentToken(token);

    const admin = createAdminClient();

    // 4. Authenticate and update heartbeat atomically.

    const { data, error } = await admin.rpc(
      "record_agent_heartbeat",
      {
        p_token_hash: tokenHash,
        p_agent_version: parsedVersion.data,
      }
    );

    if (error) {
      console.error(
        "Agent heartbeat database operation failed:",
        error.code
      );

      return {
        success: false,
        reason: "database_error",
      };
    }

    // 5. Validate database response.

    const result =
      heartbeatResponseSchema.safeParse(data);

    if (!result.success) {
      console.error(
        "Unexpected heartbeat database response."
      );

      return {
        success: false,
        reason: "database_error",
      };
    }

    return result.data;

  } catch {

    // Never log plaintext tokens or credential hashes.

    console.error(
      "Agent heartbeat service unavailable."
    );

    return {
      success: false,
      reason: "database_error",
    };

  }
}
