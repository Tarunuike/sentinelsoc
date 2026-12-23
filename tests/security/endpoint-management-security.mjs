import assert from "node:assert/strict";
import {
  randomUUID,
  randomBytes,
  createHash,
} from "node:crypto";

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
const publishable =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !secret || !publishable) {
  throw new Error("Missing Supabase environment variables.");
}

if (process.env.SENTINELSOC_RUN_DB_TESTS !== "1") {
  throw new Error("Explicit test authorization required.");
}

const options = {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
  },
};

const admin = createClient(url, secret, options);
const anonymous = createClient(url, publishable, options);

const suffix = randomBytes(6).toString("hex");
const hostname = `SOC-AUTO-TEST-${suffix}`;

const users = [];

let endpointId;
let administrator;
let adminSession;

function unwrap(result, operation) {
  if (result.error) {
    throw new Error(
      `${operation} failed: ${
        result.error.code || result.error.status || "unknown"
      }`
    );
  }

  return result.data;
}

function credential() {
  const token = "ssoc_" + randomBytes(32).toString("hex");

  return {
    p_token_hash: createHash("sha256")
      .update(token)
      .digest("hex"),
    p_token_prefix: token.slice(0, 13),
  };
}

async function createTestUser(role) {
  const email = `${role}-${suffix}@example.com`;
  const password = "Aa1!" + randomBytes(24).toString("hex");

  const { user } = unwrap(
    await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    }),
    "Create temporary user"
  );

  users.push(user.id);

  unwrap(
    await admin.from("profiles").upsert({
      id: user.id,
      full_name: `Security Test ${role}`,
      role,
      is_active: true,
    }),
    "Create test profile"
  );

  return {
    id: user.id,
    email,
    password,
  };
}

async function createSession(userId, overrides = {}) {
  const id = randomUUID();

  unwrap(
    await admin.from("user_sessions").insert({
      id,
      user_id: userId,
      ...overrides,
    }),
    "Create synthetic session"
  );

  return id;
}

function request(userId, sessionId, action, version, extra = {}) {
  return {
    p_actor_user_id: userId,
    p_actor_session_id: sessionId,
    p_endpoint_id: endpointId,
    p_action: action,
    p_expected_version: version,
    p_token_hash: null,
    p_token_prefix: null,
    ...extra,
  };
}

async function manage(args) {
  return unwrap(
    await admin.rpc("manage_endpoint", args),
    "Manage endpoint"
  );
}

async function expectDenied(label, args, reason) {
  const result = await manage(args);

  assert.equal(result.success, false, label);
  assert.equal(result.reason, reason, label);

  console.log("PASS:", label);
}

async function snapshot() {
  const endpoint = unwrap(
    await admin.from("endpoints")
      .select("management_version,is_active")
      .eq("id", endpointId)
      .single(),
    "Read endpoint"
  );

  const credentials = unwrap(
    await admin.from("agent_credentials")
      .select("id,revoked_at,expires_at")
      .eq("endpoint_id", endpointId),
    "Read credentials"
  );

  const audits = unwrap(
    await admin.from("endpoint_audit_logs")
      .select("id,action")
      .eq("endpoint_id", endpointId),
    "Read audit history"
  );

  const valid = credentials.filter(
    (c) =>
      c.revoked_at === null &&
      Date.parse(c.expires_at) > Date.now()
  );

  return {
    version: endpoint.management_version,
    active: endpoint.is_active,
    totalCredentials: credentials.length,
    validCredentials: valid.length,
    validCredentialIds: valid.map(c => c.id).sort(),
    auditCount: audits.length,
    rotationCount: audits.filter(
      a => a.action === "token_rotated"
    ).length,
  };
}

async function runTests() {
  administrator = await createTestUser("admin");
  const analyst = await createTestUser("analyst");
  const viewer = await createTestUser("viewer");

  adminSession = await createSession(administrator.id);
  const analystSession = await createSession(analyst.id);
  const viewerSession = await createSession(viewer.id);

  const revokedSession = await createSession(
    administrator.id,
    {
      revoked_at: new Date().toISOString(),
      revoke_reason: "security_test",
    }
  );

  const past = Date.now() - 7_200_000;

  const expiredSession = await createSession(
    administrator.id,
    {
      created_at: new Date(past).toISOString(),
      last_activity_at: new Date(past).toISOString(),
      expires_at: new Date(
        past + 3_600_000
      ).toISOString(),
    }
  );

  const registration = unwrap(
    await admin.rpc("register_endpoint", {
      p_actor_user_id: administrator.id,
      p_actor_session_id: adminSession,
      p_hostname: hostname,
      p_operating_system: "Security Test",
      ...credential(),
    }),
    "Register test endpoint"
  );

  assert.equal(registration.success, true);

  endpointId = registration.endpointId;

  console.log("Temporary endpoint created:", hostname);

  const before = await snapshot();

  assert.equal(before.version, 0);
  assert.equal(before.validCredentials, 1);

  const validRequest = request(
    administrator.id,
    adminSession,
    "disable",
    0
  );

  // Direct anonymous access must fail.

  const anonymousResult = await anonymous.rpc(
    "manage_endpoint",
    validRequest
  );

  assert.equal(anonymousResult.error?.code, "42501");

  console.log("PASS: Anonymous RPC denied");

  // Direct authenticated access must fail.

  const browser = createClient(url, publishable, options);

  unwrap(
    await browser.auth.signInWithPassword({
      email: analyst.email,
      password: analyst.password,
    }),
    "Temporary analyst authentication"
  );

  const authenticatedResult = await browser.rpc(
    "manage_endpoint",
    validRequest
  );

  assert.equal(authenticatedResult.error?.code, "42501");

  console.log("PASS: Authenticated RPC denied");

  // Backend role and session authorization.

  await expectDenied(
    "Analyst management denied",
    request(analyst.id, analystSession, "disable", 0),
    "access_denied"
  );

  await expectDenied(
    "Viewer management denied",
    request(viewer.id, viewerSession, "disable", 0),
    "access_denied"
  );

  await expectDenied(
    "Unknown session denied",
    request(administrator.id, randomUUID(), "disable", 0),
    "access_denied"
  );

  await expectDenied(
    "Mismatched user and session denied",
    request(administrator.id, analystSession, "disable", 0),
    "access_denied"
  );

  await expectDenied(
    "Revoked session denied",
    request(administrator.id, revokedSession, "disable", 0),
    "access_denied"
  );

  await expectDenied(
    "Expired session denied",
    request(administrator.id, expiredSession, "disable", 0),
    "access_denied"
  );

  await expectDenied(
    "Deletion of enabled endpoint denied",
    request(administrator.id, adminSession, "delete", 0),
    "disable_before_delete"
  );

  await expectDenied(
    "Invalid credential denied",
    request(administrator.id, adminSession, "rotate_token", 0),
    "invalid_credential"
  );

  assert.deepEqual(await snapshot(), before);

  console.log("PASS: Rejected requests caused no endpoint changes");

  // Concurrent rotation test.
  // Separate session IDs avoid serializing all requests
  // through a single session lock.

  const sessions = Array.from(
    { length: 10 },
    () => ({
      id: randomUUID(),
      user_id: administrator.id,
    })
  );

  unwrap(
    await admin.from("user_sessions").insert(sessions),
    "Create concurrency test sessions"
  );

  const settled = await Promise.allSettled(
    sessions.map(
      session => manage(
        request(
          administrator.id,
          session.id,
          "rotate_token",
          before.version,
          credential()
        )
      )
    )
  );

  assert.ok(
    settled.every(r => r.status === "fulfilled"),
    "Unexpected RPC error"
  );

  const results = settled.map(r => r.value);

  const accepted = results.filter(r => r.success === true);

  const rejected = results.filter(
    r =>
      r.success === false &&
      r.reason === "stale_endpoint"
  );

  console.log("\nConcurrent rotation results:");
  console.log("Requests:", results.length);
  console.log("Accepted:", accepted.length);
  console.log("Stale requests rejected:", rejected.length);

  assert.equal(accepted.length, 1);
  assert.equal(rejected.length, 9);

  const after = await snapshot();

  console.table({ before, after });

  assert.equal(after.version, before.version + 1);

  assert.equal(
    after.totalCredentials,
    before.totalCredentials + 1
  );

  assert.equal(after.validCredentials, 1);

  assert.equal(
    after.validCredentialIds[0],
    accepted[0].credentialId
  );

  assert.equal(
    after.rotationCount,
    before.rotationCount + 1
  );

  assert.equal(after.auditCount, before.auditCount + 1);

  console.log("PASS: Concurrent rotation protection");
  console.log("PASS: Credential and audit integrity");

  console.log("\nTEST RESULT: PASS");
}

async function cleanup() {
  if (administrator && adminSession) {
    try {
      const record = unwrap(
        await admin.from("endpoints")
          .select("id,is_active,management_version")
          .eq("hostname", hostname)
          .eq("registered_by", administrator.id)
          .maybeSingle(),
        "Find temporary endpoint"
      );

      if (record) {
        endpointId = record.id;
        let version = record.management_version;

        if (record.is_active) {
          const result = await manage(
            request(
              administrator.id,
              adminSession,
              "disable",
              version
            )
          );

          assert.equal(result.success, true);
          version++;
        }

        const result = await manage(
          request(
            administrator.id,
            adminSession,
            "delete",
            version
          )
        );

        assert.equal(result.success, true);

        console.log("Temporary endpoint removed.");
      }
    } catch {
      process.exitCode = 1;
      console.error(
        "Endpoint cleanup failed. Inspect:", hostname
      );
    }
  }

  for (const id of users) {
    try {
      unwrap(
        await admin.auth.admin.deleteUser(id),
        "Delete temporary user"
      );
    } catch {
      process.exitCode = 1;
      console.error("Temporary user cleanup failed:", id);
    }
  }

  if (!process.exitCode) {
    console.log("Temporary test users removed.");
    console.log("Administrative audit history preserved.");
    console.log("FINAL RESULT: PASS");
  } else {
    console.error("FINAL RESULT: FAIL");
  }
}

try {
  await runTests();
} catch (error) {
  process.exitCode = 1;
  console.error("TEST FAILED:", error.message);
} finally {
  await cleanup();
}
