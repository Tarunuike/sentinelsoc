"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { registerEndpoint } from "@/lib/agents/register-endpoint";

export type RegistrationState =
  | {
      status: "idle";
    }
  | {
      status: "error";
      message: string;
    }
  | {
      status: "success";
      endpointId: string;
      credentialId: string;
      hostname: string;
      operatingSystem: string;
      token: string;
      expiresAt: string;
    };

const formSchema = z.object({
  hostname: z
    .string()
    .trim()
    .min(1)
    .max(63)
    .regex(/^[A-Za-z0-9][A-Za-z0-9.-]*$/),

  operatingSystem: z
    .string()
    .trim()
    .min(1)
    .max(100),
});

export async function registerEndpointAction(
  previousState: RegistrationState,
  formData: FormData
): Promise<RegistrationState> {

  await requireUser(["admin"]);

  if (previousState.status === "success") {
    return {
      status: "error",
      message: "Registration already completed.",
    };
  }

  const parsed = formSchema.safeParse({
    hostname: formData.get("hostname"),
    operatingSystem: formData.get("operatingSystem"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Enter a valid hostname and operating system.",
    };
  }

  try {
    const result = await registerEndpoint(parsed.data);

    return {
      status: "success",
      ...result,
    };
  } catch {
    return {
      status: "error",
      message: "Registration could not be confirmed. Check the inventory before retrying.",
    };
  }
}
