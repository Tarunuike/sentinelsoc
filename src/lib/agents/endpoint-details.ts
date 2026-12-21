import "server-only";

import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { createAdminClient } from "@/lib/supabase/admin";

export async function getEndpointDetails(
  endpointId: string
) {
  await requireUser(["admin"]);

  const parsed = z.string().uuid().safeParse(endpointId);

  if (!parsed.success) {
    return null;
  }

  const admin = createAdminClient();

  const { data: endpoint, error: endpointError } =
    await admin
      .from("endpoints")
      .select(
        "id,hostname,operating_system,ip_address,agent_version,is_active,status,last_seen,created_at,updated_at"
      )
      .eq("id", parsed.data)
      .maybeSingle();

  if (endpointError) {
    console.error(
      "Endpoint details query failed:",
      endpointError.code
    );

    throw new Error("Unable to retrieve endpoint details.");
  }

  if (!endpoint) {
    return null;
  }

  const [credentialResult, auditResult] =
    await Promise.all([
      admin
        .from("agent_credentials")
        .select(
          "id,token_prefix,created_at,expires_at,last_used_at,revoked_at,revoke_reason"
        )
        .eq("endpoint_id", parsed.data)
        .order("created_at", { ascending: false })
        .limit(100),

      admin
        .from("endpoint_audit_logs")
        .select(
          "id,hostname,action,actor_user_id,details,created_at"
        )
        .eq("endpoint_id", parsed.data)
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

  if (credentialResult.error || auditResult.error) {
    console.error(
      "Endpoint history query failed:",
      credentialResult.error?.code,
      auditResult.error?.code
    );

    throw new Error("Unable to retrieve endpoint history.");
  }

  const now = Date.now();

  const credentials = (credentialResult.data ?? []).map(
    (credential) => ({
      ...credential,

      status: credential.revoked_at
        ? "Revoked"
        : Date.parse(credential.expires_at) <= now
          ? "Expired"
          : "Valid",
    })
  );


  return {
    endpoint,
    credentials,
    auditLogs: auditResult.data ?? [],
    checkedAt: now,
  };
}
