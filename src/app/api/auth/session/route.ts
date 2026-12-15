import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getSessionIdentity,
  validateSession,
} from "@/lib/auth/session-manager";

function respond(
  data: object,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
    },
  });
}

async function checkSession(touch: boolean) {
  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return respond({
      valid: false,
      reason: "unauthenticated",
    }, 401);
  }

  const identity = await getSessionIdentity();

  if (!identity || identity.userId !== user.id) {
    return respond({
      valid: false,
      reason: "access_denied",
    }, 401);
  }

  const result = await validateSession(
    identity,
    touch
  );

  if (!result.valid) {
    return respond(
      result,
      result.reason === "database_error"
        ? 503
        : 401
    );
  }

  return respond(result);
}

export async function GET() {
  return checkSession(false);
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");

  if (origin !== request.nextUrl.origin) {
    return respond({
      valid: false,
      reason: "invalid_origin",
    }, 403);
  }

  if (
    request.headers.get("x-session-activity") !== "1"
  ) {
    return respond({
      valid: false,
      reason: "invalid_request",
    }, 400);
  }

  return checkSession(true);
}
