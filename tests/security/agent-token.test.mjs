import test from "node:test";
import assert from "node:assert/strict";

import {
  generateAgentToken,
  hashAgentToken,
  isValidAgentToken,
  extractAgentToken,
} from "../../src/lib/agents/agent-token.ts";

test("Token format and length", () => {
  const result = generateAgentToken();

  assert.equal(result.token.length, 69);
  assert.equal(result.token.startsWith("ssoc_"), true);
  assert.equal(isValidAgentToken(result.token), true);
});

test("SHA-256 hash format", () => {
  const result = generateAgentToken();

  assert.match(result.tokenHash, /^[0-9a-f]{64}$/);
  assert.notEqual(result.token, result.tokenHash);
});

test("Hash consistency", () => {
  const result = generateAgentToken();

  assert.equal(
    hashAgentToken(result.token),
    result.tokenHash
  );
});

test("Token prefix correctness", () => {
  const result = generateAgentToken();

  assert.equal(result.tokenPrefix.length, 13);
  assert.equal(
    result.tokenPrefix,
    result.token.slice(0, 13)
  );
});

test("Generated tokens are unique in sample", () => {
  const tokens = new Set();

  for (let i = 0; i < 1000; i++) {
    tokens.add(generateAgentToken().token);
  }

  assert.equal(tokens.size, 1000);
});

test("Malformed tokens are rejected", () => {
  const invalidTokens = [
    "",
    "password123",
    "ssoc_invalid",
    "ssoc_" + "g".repeat(64),
    "ssoc_" + "a".repeat(63),
    "ssoc_" + "a".repeat(65),
    null,
    undefined,
    123,
  ];

  for (const token of invalidTokens) {
    assert.equal(isValidAgentToken(token), false);
  }
});

test("Hashing invalid tokens fails", () => {
  assert.throws(() => {
    hashAgentToken("invalid-token");
  });
});

test("Valid Bearer token extraction", () => {
  const { token } = generateAgentToken();

  assert.equal(
    extractAgentToken(`Bearer ${token}`),
    token
  );
});

test("Invalid authorization headers are rejected", () => {
  const { token } = generateAgentToken();

  const invalidHeaders = [
    null,
    "",
    token,
    `Basic ${token}`,
    `Bearer ${token} extra`,
    `Bearer ${token}, Bearer ${token}`,
    "Bearer invalid",
  ];

  for (const header of invalidHeaders) {
    assert.equal(extractAgentToken(header), null);
  }
});

test("Different tokens produce different hashes", () => {
  const first = generateAgentToken();
  const second = generateAgentToken();

  assert.notEqual(first.tokenHash, second.tokenHash);
});
