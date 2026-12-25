import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    {
      error: "Local workspace store bypass has been permanently disabled. Authenticate with Supabase Auth.",
      code: "LOCAL_BYPASS_DISABLED",
    },
    { status: 410 },
  );
}

export async function POST() {
  return NextResponse.json(
    {
      error: "Local workspace store bypass has been permanently disabled. Authenticate with Supabase Auth.",
      code: "LOCAL_BYPASS_DISABLED",
    },
    { status: 410 },
  );
}
