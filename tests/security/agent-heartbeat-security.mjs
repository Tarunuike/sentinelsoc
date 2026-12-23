import assert from "node:assert/strict";
import {
  randomBytes,
  createHash,
} from "node:crypto";

import { createClient } from "@supabase/supabase-js";

if (process.env.SENTINELSOC_RUN_DB_TESTS !== "1") {
  throw new Error("Explicit test authorization required.");
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;

if (!url || !secret) {
  throw new Error("Missing Supabase environment variables.");
}

const admin = createClient(url, secret, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
  },
});

const apiUrl =
  "http://127.0.0.1:3000/api/agent/heartbeat";

const hostname =
  "SOC-HB-TEST-" + randomBytes(6).toString("hex");

const token =
  "ssoc_" + randomBytes(32).toString("hex");

const tokenHash = createHash("sha256")
  .update(token)
  .digest("hex");

const fakeToken =
  "ssoc_" + randomBytes(32).toString("hex");

let endpointId;
let credentialId;

function unwrap(result, operation) {
  if (result.error) {
    throw new Error(
      `${operation} failed: ${result.error.code}`
    );
  }

  return result.data;
}

async function send({
  authorization = `Bearer ${fakeToken}`,
  body = JSON.stringify({ agentVersion: "1.0.0" }),
  contentType = "application/json",
  headers = {},
  method = "POST",
} = {}) {

  const requestHeaders = {
    "Content-Type": contentType,
    ...headers,
  };

  if (authorization !== null) {
    requestHeaders.Authorization = authorization;
  }

  const response = await fetch(apiUrl, {
    method,
    headers: requestHeaders,
    body: method === "POST" ? body : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });

  const data = method === "POST"
    ? await response.json()
    : null;

  return {
    status: response.status,
    headers: response.headers,
    data,
  };
}

async function reject(label, request, status, reason) {
  const response = await send(request);

  assert.equal(response.status, status, label);

  assert.equal(response.data.success, false);
  assert.equal(response.data.reason, reason);

  assert.ok(
    response.headers
      .get("cache-control")
      ?.includes("no-store")
  );

  if (status === 401) {
    assert.equal(
      response.headers.get("www-authenticate"),
      "Bearer"
    );
  }

  console.log("PASS:", label);

  return response;
}

async function snapshot() {

  const endpoint = unwrap(
    await admin.from("endpoints")
      .select(
        "status,is_active,last_seen,agent_version,management_version,updated_at"
      )
      .eq("id", endpointId)
      .single(),
    "Read endpoint"
  );

  const credential = unwrap(
    await admin.from("agent_credentials")
      .select("last_used_at,revoked_at,expires_at")
      .eq("id", credentialId)
      .single(),
    "Read credential"
  );

  return {
    endpoint,
    credential,
  };
}

async function updateEndpoint(values) {
  unwrap(
    await admin.from("endpoints")
      .update(values)
      .eq("id", endpointId),
    "Update test endpoint"
  );
}

async function updateCredential(values) {
  unwrap(
    await admin.from("agent_credentials")
      .update(values)
      .eq("id", credentialId),
    "Update test credential"
  );
}

async function run() {

  // Create an isolated endpoint fixture.

  const endpoint = unwrap(
    await admin.from("endpoints")
      .insert({
        hostname,
        operating_system: "Security Test",
        status: "offline",
        is_active: true,
      })
      .select("id")
      .single(),
    "Create temporary endpoint"
  );

  endpointId = endpoint.id;

  const credential = unwrap(
    await admin.from("agent_credentials")
      .insert({
        endpoint_id: endpointId,
        token_hash: tokenHash,
        token_prefix: token.slice(0, 13),
      })
      .select("id")
      .single(),
    "Create temporary credential"
  );

  credentialId = credential.id;

  console.log("Temporary endpoint created:", hostname);

  const initial = await snapshot();

  // Request validation tests.

  await reject(
    "Missing authorization",
    { authorization: null },
    401,
    "invalid_credentials"
  );

  await reject(
    "Malformed Bearer token",
    { authorization: "Bearer invalid" },
    401,
    "invalid_credentials"
  );

  await reject(
    "Unknown token",
    {},
    401,
    "invalid_credentials"
  );

  await reject(
    "Invalid JSON",
    { body: '{"agentVersion":' },
    400,
    "invalid_json"
  );

  await reject(
    "Unsupported content type",
    { contentType: "text/plain" },
    415,
    "unsupported_media_type"
  );

  await reject(
    "Unsupported content encoding",
    { headers: { "Content-Encoding": "gzip" } },
    415,
    "unsupported_content_encoding"
  );

  await reject(
    "Client-supplied endpoint ID",
    {
      body: JSON.stringify({
        agentVersion: "1.0.0",
        endpointId: "fake-id",
      }),
    },
    400,
    "invalid_request"
  );

  await reject(
    "Invalid agent version",
    {
      body: JSON.stringify({
        agentVersion: "invalid version!",
      }),
    },
    400,
    "invalid_request"
  );

  await reject(
    "Oversized request",
    {
      body: JSON.stringify({
        agentVersion: "A".repeat(2048),
      }),
    },
    413,
    "payload_too_large"
  );

  const getResponse = await send({
    method: "GET",
    authorization: null,
  });

  assert.equal(getResponse.status, 405);

  console.log("PASS: Unsupported GET method");

  assert.deepEqual(await snapshot(), initial);

  console.log(
    "PASS: Rejected requests did not change endpoint data"
  );

  // Concurrent heartbeat test.

  const settled = await Promise.allSettled(
    Array.from(
      { length: 5 },
      () => send({
        authorization: `Bearer ${token}`,
      })
    )
  );

  assert.ok(
    settled.every(r => r.status === "fulfilled"),
    "Unexpected concurrent request error"
  );

  const results = settled.map(r => r.value);

  const accepted = results.filter(
    r => r.status === 200
  );

  const limited = results.filter(
    r => r.status === 429
  );

  console.log("\nConcurrent heartbeat results");
  console.log("Requests:", results.length);
  console.log("Accepted:", accepted.length);
  console.log("Rate limited:", limited.length);

  assert.equal(accepted.length, 1);
  assert.equal(limited.length, 4);

  for (const result of limited) {
    assert.equal(result.data.success, false);
    assert.equal(result.data.reason, "rate_limited");

    assert.equal(
      Number(result.headers.get("retry-after")),
      result.data.retryAfterSeconds
    );

    assert.ok(result.data.retryAfterSeconds >= 1);
    assert.ok(result.data.retryAfterSeconds <= 10);
  }

  assert.equal(accepted[0].data.success, true);

  assert.equal(
    accepted[0].data.endpointId,
    endpointId
  );

  assert.equal(
    accepted[0].data.heartbeatIntervalSeconds,
    30
  );

  console.log("PASS: Atomic heartbeat rate limiting");

  const after = await snapshot();

  assert.equal(after.endpoint.status, "online");
  assert.equal(after.endpoint.agent_version, "1.0.0");

  assert.equal(after.endpoint.management_version, 0);

  assert.ok(after.endpoint.last_seen);
  assert.ok(after.credential.last_used_at);

  assert.equal(
    Date.parse(after.endpoint.last_seen),
    Date.parse(after.credential.last_used_at)
  );

  assert.equal(
    Date.parse(after.endpoint.last_seen),
    Date.parse(accepted[0].data.lastSeen)
  );

  console.log("PASS: Heartbeat database integrity");
  console.log("PASS: Management version preserved");

  // Disabled endpoint test.

  await updateEndpoint({
    is_active: false,
    status: "offline",
  });

  let before = await snapshot();

  await reject(
    "Disabled endpoint",
    { authorization: `Bearer ${token}` },
    403,
    "endpoint_disabled"
  );

  assert.deepEqual(await snapshot(), before);

  // Revoked token test.

  await updateEndpoint({
    is_active: true,
    status: "offline",
    last_seen: null,
  });

  await updateCredential({
    revoked_at: new Date().toISOString(),
    revoke_reason: "security_test",
  });

  before = await snapshot();

  await reject(
    "Revoked credential",
    { authorization: `Bearer ${token}` },
    401,
    "invalid_credentials"
  );

  assert.deepEqual(await snapshot(), before);

  // Expired token test.

  await updateCredential({
    revoked_at: null,
    revoke_reason: null,
    created_at: new Date(
      Date.now() - 172800000
    ).toISOString(),
    expires_at: new Date(
      Date.now() - 86400000
    ).toISOString(),
  });

  before = await snapshot();

  await reject(
    "Expired credential",
    { authorization: `Bearer ${token}` },
    401,
    "invalid_credentials"
  );

  assert.deepEqual(await snapshot(), before);

  console.log(
    "PASS: Invalid credentials cannot update heartbeats"
  );

  console.log("\nTEST RESULT: PASS");
}

try {

  await run();

} catch (error) {

  process.exitCode = 1;

  console.error("TEST FAILED:", error.message);

} finally {

  if (endpointId) {

    const { error } = await admin
      .from("endpoints")
      .delete()
      .eq("id", endpointId)
      .eq("hostname", hostname);

    if (error) {
      process.exitCode = 1;
      console.error(
        "Cleanup failed. Inspect:", hostname
      );
    } else {
      console.log("Temporary endpoint removed.");
    }
  }

  console.log(
    "FINAL RESULT:",
    process.exitCode ? "FAIL" : "PASS"
  );
}
