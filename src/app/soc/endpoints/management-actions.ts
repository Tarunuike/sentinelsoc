"use server";

import { z } from "zod";
import { unstable_rethrow } from "next/navigation";

import { requireUser } from "@/lib/auth/require-user";

import {
  manageEndpoint,
  type EndpointAction,
  type EndpointManagementFailureReason,
} from "@/lib/agents/manage-endpoint";

export type ManagementState =
  | {
      status: "idle";
    }
  | {
      status: "error";
      message: string;
    }
  | {
      status: "success";
      action: EndpointAction;
      endpointId: string;
      message: string;
      credentialId: string | null;
      expiresAt: string | null;
      token: string | null;
    };

const requestSchema = z.object({
  endpointId: z.string().uuid(),

  action: z.enum([
    "rotate_token",
    "disable",
    "enable",
    "delete",
  ]),

  confirmation: z.literal("confirmed"),
});

const failureMessages: Record<
  EndpointManagementFailureReason,
  string
> = {
  access_denied:
    "Administrator authorization is required.",

  invalid_action:
    "Invalid management operation.",

  endpoint_not_found:
    "Endpoint no longer exists.",

  endpoint_disabled:
    "Enable the endpoint before rotating its token.",

  invalid_credential:
    "Unable to generate a valid credential.",

  already_disabled:
    "This endpoint is already disabled.",

  already_enabled:
    "This endpoint is already enabled.",

  disable_before_delete:
    "Disable the endpoint before deleting it.",

  historical_data_exists:
    "Deletion blocked because historical security data exists.",
};

const successMessages: Record<
  EndpointAction,
  string
> = {
  rotate_token:
    "Agent token regenerated successfully.",

  disable:
    "Endpoint disabled successfully.",

  enable:
    "Endpoint enabled successfully.",

  delete:
    "Endpoint deleted successfully.",
};

export async function manageEndpointAction(
  _previousState: ManagementState,
  formData: FormData
): Promise<ManagementState> {

  // Never trust administrator identity supplied
  // by the browser.
  await requireUser(["admin"]);

  const parsed = requestSchema.safeParse({
    endpointId: formData.get("endpointId"),
    action: formData.get("action"),
    confirmation: formData.get("confirmation"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message:
        "Invalid request or missing confirmation.",
    };
  }

  try {
    const result = await manageEndpoint(
      parsed.data.endpointId,
      parsed.data.action
    );

    if (!result.success) {
      return {
        status: "error",
        message: failureMessages[result.reason],
      };
    }

    return {
      status: "success",
      action: result.action,
      endpointId: result.endpointId,
      message: successMessages[result.action],
      credentialId: result.credentialId,
      expiresAt: result.expiresAt,
      token: result.token,
    };

  } catch (error) {

    unstable_rethrow(error);

    return {
      status: "error",
      message:
        "Operation could not be confirmed. Refresh the endpoint inventory before retrying.",
    };
  }
}
