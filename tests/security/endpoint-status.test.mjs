import test from "node:test";
import assert from "node:assert/strict";

import {
  getEndpointStatus,
} from "../../src/lib/agents/endpoint-status.ts";

const now = Date.parse("2026-12-23T12:00:00Z");

function classify(active, ageMs) {
  return getEndpointStatus(
    {
      is_active: active,
      last_seen: new Date(now - ageMs).toISOString(),
    },
    now
  );
}

test("Recent heartbeat produces Online", () => {
  assert.equal(classify(true, 30_000), "Online");
});

test("Stale heartbeat produces Offline", () => {
  assert.equal(classify(true, 180_000), "Offline");
});

test("Disabled endpoint with recent heartbeat", () => {
  assert.equal(classify(false, 30_000), "Disabled");
});

test("Disabled endpoint with stale heartbeat", () => {
  assert.equal(classify(false, 180_000), "Disabled");
});

test("Missing heartbeat produces Offline", () => {
  assert.equal(
    getEndpointStatus({
      is_active: true,
      last_seen: null,
    }, now),
    "Offline"
  );
});

test("Disabled endpoint without heartbeat", () => {
  assert.equal(
    getEndpointStatus({
      is_active: false,
      last_seen: null,
    }, now),
    "Disabled"
  );
});

test("Invalid heartbeat produces Offline", () => {
  assert.equal(
    getEndpointStatus({
      is_active: true,
      last_seen: "invalid",
    }, now),
    "Offline"
  );
});

test("Future heartbeat produces Offline", () => {
  assert.equal(classify(true, -1000), "Offline");
});

test("Heartbeat at 120-second boundary is Offline", () => {
  assert.equal(classify(true, 120_000), "Offline");
});

test("Heartbeat just below timeout is Online", () => {
  assert.equal(classify(true, 119_999), "Online");
});
