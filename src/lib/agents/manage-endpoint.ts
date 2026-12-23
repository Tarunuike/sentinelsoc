import "server-only";

import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { getSessionIdentity } from "@/lib/auth/session-manager";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateAgentToken } from "@/lib/agents/agent-token";

const uuidSchema = z.string().uuid();

const actionSchema = z.enum([
  "rotate_token",
  "disable",
  "enable",
  "delete",
]);

export type EndpointAction = z.infer<typeof actionSchema>;

const managementResponseSchema = z.discriminatedUnion(
  "success",
  [
    z.object({
      success: z.literal(true),
      action: actionSchema,
      endpointId: z.string().uuid(),
      credentialId: z.string().uuid().nullable(),
      expiresAt: z.string().nullable(),
    }),

    z.object({
      success: z.literal(false),
      reason: z.enum([
        "access_denied",
        "invalid_action",
        "endpoint_not_found",
        "stale_endpoint",
        "endpoint_disabled",
        "invalid_credential",
        "already_disabled",
        "already_enabled",
        "disable_before_delete",
        "historical_data_exists",
      ]),
    }),
  ]
);

export type EndpointManagementFailureReason =
  | "access_denied"
  | "invalid_action"
  | "endpoint_not_found"
  | "stale_endpoint"
  | "endpoint_disabled"
  | "invalid_credential"
  | "already_disabled"
  | "already_enabled"
  | "disable_before_delete"
  | "historical_data_exists";

export type EndpointManagementResult =
  | {
      success: true;
      action: EndpointAction;
      endpointId: string;
      credentialId: string | null;
      expiresAt: string | null;
      token: string | null;
    }
  | {
      success: false;
      reason: EndpointManagementFailureReason;
    };

export async function manageEndpoint(
  endpointId: string,
  action: EndpointAction,
  expectedVersion: number
): Promise<EndpointManagementResult> {

  const parsedId = uuidSchema.safeParse(endpointId);
  const parsedAction = actionSchema.safeParse(action);

  const parsedVersion = z.number()
    .int()
    .min(0)
    .max(2147483647)
    .safeParse(expectedVersion);

  if (
    !parsedId.success ||
    !parsedAction.success ||
    !parsedVersion.success
  ) {
    throw new Error("Invalid endpoint management request.");
  }

  // Authorization is performed before using
  // the privileged Supabase client.
  const { user } = await requireUser(["admin"]);

  const identity = await getSessionIdentity();

  if (!identity || identity.userId !== user.id) {
    throw new Error("Administrator session invalid.");
  }

  // Generate replacement credentials only when
  // the administrator requests token rotation.
  const credential =
    parsedAction.data === "rotate_token"
      ? generateAgentToken()
      : null;

  const admin = createAdminClient();

  const { data, error } = await admin.rpc(
    "manage_endpoint",
    {
      p_actor_user_id: identity.userId,
      p_actor_session_id: identity.sessionId,
      p_endpoint_id: parsedId.data,
      p_action: parsedAction.data,
      p_expected_version: parsedVersion.data,
      p_token_hash: credential?.tokenHash ?? null,
      p_token_prefix: credential?.tokenPrefix ?? null,
    }
  );

  if (error) {
    console.error(
      "Endpoint management database error:",
      error.code
    );

    throw new Error(
      "Endpoint management database operation failed."
    );
  }

  const result =
    managementResponseSchema.safeParse(data);

  if (!result.success) {
    throw new Error(
      "Unexpected endpoint management response."
    );
  }

  if (!result.data.success) {
    return {
      success: false,
      reason: result.data.reason,
    };
  }

  if (result.data.action !== parsedAction.data ||
      result.data.endpointId !== parsedId.data) {
    throw new Error(
      "Endpoint management response mismatch."
    );
  }

  if (
    parsedAction.data === "rotate_token" &&
    (!credential ||
      !result.data.credentialId ||
      !result.data.expiresAt)
  ) {
    throw new Error(
      "Token rotation response incomplete."
    );
  }

  return {
    success: true,
    action: result.data.action,
    endpointId: result.data.endpointId,
    credentialId: result.data.credentialId,
    expiresAt: result.data.expiresAt,
    token: credential?.token ?? null,
  };
}
