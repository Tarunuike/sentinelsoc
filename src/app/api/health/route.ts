
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  // Only allow this endpoint in development.
  if (process.env.NODE_ENV !== "development") {
    return new NextResponse(null, {
      status: 404,
    });
  }

  try {
    const supabase = createAdminClient();

    const { count, error } = await supabase
      .from("detection_rules")
      .select("id", {
        count: "exact",
        head: true,
      });

    if (error) {
      console.error(
        "Database health check failed:",
        error.code
      );

      return NextResponse.json(
        {
          application: "SentinelSOC",
          status: "unhealthy",
          database: "connection_failed",
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      application: "SentinelSOC",
      status: "healthy",
      database: "connected",
      detectionRules: count,
      timestamp: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      {
        application: "SentinelSOC",
        status: "unhealthy",
        database: "configuration_error",
      },
      { status: 503 }
    );
  }
}

