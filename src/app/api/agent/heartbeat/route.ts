import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import {
  extractAgentToken,
} from "@/lib/agents/agent-token";

import {
  agentVersionSchema,
  recordAgentHeartbeat,
} from "@/lib/agents/agent-heartbeat";

const MAX_BODY_BYTES = 1024;

// Reject unknown request fields.

const requestSchema = z.strictObject({
  agentVersion: agentVersionSchema,
});

// Standard secure JSON response.

function respond(
  data: object,
  status: number,
  extraHeaders: Record<string, string> = {}
) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders,
    },
  });
}

// Read JSON with an enforced size limit.

async function readJsonBody(request: NextRequest) {

  if (!request.body) {
    return {
      success: false as const,
      status: 400,
    };
  }

  const reader = request.body.getReader();

  const buffer = new Uint8Array(MAX_BODY_BYTES);

  let total = 0;

  try {

    while (true) {

      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      if (total + value.byteLength > MAX_BODY_BYTES) {

        void reader.cancel().catch(() => {});

        return {
          success: false as const,
          status: 413,
        };

      }

      buffer.set(value, total);

      total += value.byteLength;

    }

    const text = new TextDecoder(
      "utf-8",
      { fatal: true }
    ).decode(buffer.subarray(0, total));

    const data: unknown = JSON.parse(text);

    return {
      success: true as const,
      data,
    };

  } catch {

    return {
      success: false as const,
      status: 400,
    };

  } finally {

    reader.releaseLock();

  }
}

export async function POST(request: NextRequest) {

  // 1. Validate authorization header structure.

  const authorization =
    request.headers.get("authorization");

  if (!extractAgentToken(authorization)) {

    return respond(
      {
        success: false,
        reason: "invalid_credentials",
      },
      401,
      {
        "WWW-Authenticate": "Bearer",
      }
    );

  }

  // 2. Enforce JSON content type.

  const contentType = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();

  if (contentType !== "application/json") {

    return respond(
      {
        success: false,
        reason: "unsupported_media_type",
      },
      415
    );

  }

  // 3. Reject compressed request bodies.

  const contentEncoding = request.headers
    .get("content-encoding")
    ?.trim()
    .toLowerCase();

  if (
    contentEncoding &&
    contentEncoding !== "identity"
  ) {

    return respond(
      {
        success: false,
        reason: "unsupported_content_encoding",
      },
      415
    );

  }

  // 4. Check declared request size.

  const contentLength =
    request.headers.get("content-length");

  if (contentLength !== null) {

    if (!/^[0-9]+$/.test(contentLength)) {

      return respond(
        {
          success: false,
          reason: "invalid_content_length",
        },
        400
      );

    }

    if (Number(contentLength) > MAX_BODY_BYTES) {

      return respond(
        {
          success: false,
          reason: "payload_too_large",
        },
        413
      );

    }
  }

  // 5. Parse body with actual byte limit.

  const body = await readJsonBody(request);

  if (!body.success) {

    return respond(
      {
        success: false,
        reason: body.status === 413
          ? "payload_too_large"
          : "invalid_json",
      },
      body.status
    );

  }

  // 6. Validate request schema.

  const parsed = requestSchema.safeParse(body.data);

  if (!parsed.success) {

    return respond(
      {
        success: false,
        reason: "invalid_request",
      },
      400
    );

  }

  // 7. Authenticate and record heartbeat.

  const result = await recordAgentHeartbeat(
    authorization,
    parsed.data.agentVersion
  );

  if (result.success) {
    return respond(result, 200);
  }

  // 8. Map backend responses to HTTP status codes.

  switch (result.reason) {

    case "invalid_credentials":

      return respond(result, 401, {
        "WWW-Authenticate": "Bearer",
      });

    case "invalid_agent_version":

      return respond(result, 400);

    case "endpoint_disabled":

      return respond(result, 403);

    case "rate_limited":

      return respond(result, 429, {
        "Retry-After": String(
          result.retryAfterSeconds
        ),
      });

    case "database_error":

      return respond(
        {
          success: false,
          reason: "service_unavailable",
        },
        503
      );

  }
}
