import "server-only";

import {
  randomBytes,
  createHash,
} from "node:crypto";

const TOKEN_PREFIX = "ssoc_";
const TOKEN_RANDOM_BYTES = 32;

const TOKEN_PATTERN = /^ssoc_[0-9a-f]{64}$/;

export interface GeneratedAgentToken {
  token: string;
  tokenHash: string;
  tokenPrefix: string;
}

/**
 * Validate the structure of an agent token.
 */
export function isValidAgentToken(
  token: unknown
): token is string {
  return (
    typeof token === "string" &&
    TOKEN_PATTERN.test(token)
  );
}

/**
 * Generate a SHA-256 hash of an agent token.
 */
export function hashAgentToken(
  token: string
): string {
  if (!isValidAgentToken(token)) {
    throw new Error("Invalid agent token format.");
  }

  return createHash("sha256")
    .update(token, "utf8")
    .digest("hex");
}

/**
 * Generate a cryptographically secure agent token.
 *
 * The plaintext token must only be delivered
 * to the authorized administrator during issuance.
 */
export function generateAgentToken(): GeneratedAgentToken {
  const randomValue = randomBytes(
    TOKEN_RANDOM_BYTES
  ).toString("hex");

  const token = `${TOKEN_PREFIX}${randomValue}`;

  return {
    token,
    tokenHash: hashAgentToken(token),
    tokenPrefix: token.slice(0, 13),
  };
}

/**
 * Extract an agent token from an HTTP
 * Authorization header.
 */
export function extractAgentToken(
  authorization: string | null
): string | null {
  if (!authorization || authorization.length > 76) {
    return null;
  }

  const match = /^Bearer (ssoc_[0-9a-f]{64})$/i.exec(
    authorization
  );

  if (!match) {
    return null;
  }

  const token = match[1];

  return isValidAgentToken(token)
    ? token
    : null;
}
