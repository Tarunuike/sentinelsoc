import "server-only";

import {
  createHmac,
  createSecretKey,
} from "node:crypto";

const HEX_256 = /^[0-9a-f]{64}$/;

function getHmacKey() {
  const hexSecret = process.env.LOGIN_HMAC_SECRET;

  if (!hexSecret || !HEX_256.test(hexSecret)) {
    throw new Error(
      "LOGIN_HMAC_SECRET must contain 64 lowercase hexadecimal characters."
    );
  }

  return createSecretKey(
    Buffer.from(hexSecret, "hex")
  );
}

export function normalizeLoginEmail(
  email: string
): string {
  return email.trim().toLowerCase();
}

export function hashLoginIdentifier(
  email: string
): string {
  const normalizedEmail =
    normalizeLoginEmail(email);

  if (
    normalizedEmail.length === 0 ||
    normalizedEmail.length > 254
  ) {
    throw new Error("Invalid login identifier.");
  }

  return createHmac(
    "sha256",
    getHmacKey()
  )
    .update(normalizedEmail, "utf8")
    .digest("hex");
}
