import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;

if (!url || !secret) {
  throw new Error("Missing Supabase environment variables.");
}

const supabase = createClient(url, secret, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
  },
});

const identifier = randomBytes(32).toString("hex");

const TOTAL_REQUESTS = 10;
const EXPECTED_ALLOWED = 5;
const EXPECTED_BLOCKED = 5;

async function reserveAttempt(index) {
  const start = performance.now();

  const { data, error } = await supabase.rpc(
    "reserve_login_attempt",
    {
      p_identifier_hash: identifier,
    }
  );

  if (error) {
    return {
      request: index,
      status: "ERROR",
      code: error.code,
    };
  }

  return {
    request: index,
    status:
      data?.allowed === true
        ? "ALLOWED"
        : data?.allowed === false &&
          data?.reason === "rate_limited"
        ? "BLOCKED"
        : "ERROR",
    duration_ms: Math.round(
      performance.now() - start
    ),
  };
}

async function runTest() {
  console.log("\nSentinelSOC Security Test");
  console.log("Concurrent Login Rate Limiting");
  console.log("------------------------------");

  try {
    const results = await Promise.all(
      Array.from(
        { length: TOTAL_REQUESTS },
        (_, i) => reserveAttempt(i + 1)
      )
    );

    console.table(results);

    const allowed = results.filter(
      (r) => r.status === "ALLOWED"
    ).length;

    const blocked = results.filter(
      (r) => r.status === "BLOCKED"
    ).length;

    const errors = results.filter(
      (r) => r.status === "ERROR"
    ).length;

    const { count, error } = await supabase
      .from("login_attempts")
      .select("id", {
        count: "exact",
        head: true,
      })
      .eq("identifier_hash", identifier);

    if (error) {
      throw new Error(
        "Unable to verify database reservations."
      );
    }

    console.log("\nTest Summary");
    console.log("Total requests:", TOTAL_REQUESTS);
    console.log("Allowed:", allowed);
    console.log("Blocked:", blocked);
    console.log("Errors:", errors);
    console.log("Database reservations:", count);

    const passed =
      allowed === EXPECTED_ALLOWED &&
      blocked === EXPECTED_BLOCKED &&
      errors === 0 &&
      count === EXPECTED_ALLOWED;

    console.log(
      "\nFINAL RESULT:",
      passed ? "PASS" : "FAIL"
    );

    if (!passed) {
      process.exitCode = 1;
    }
  } finally {
    const { error } = await supabase
      .from("login_attempts")
      .delete()
      .eq("identifier_hash", identifier);

    if (error) {
      console.error("Test cleanup failed:", error.code);
      process.exitCode = 1;
    } else {
      console.log("Synthetic test records cleaned up.");
    }
  }
}

await runTest();
