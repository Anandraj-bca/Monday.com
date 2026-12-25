import { NextResponse } from "next/server";
import {
  getAiConfigurationStatus,
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

export async function GET() {
  return NextResponse.json({
    ok: true,
    product: "Vimi Workspace",
    organization: "Vimi Magic",
    persistenceMode: isSupabaseConfigured() ? "supabase" : "local-store",
    supabaseConfigured: isSupabaseConfigured(),
    serviceRoleConfigured: isServiceRoleConfigured(),
    ai: getAiConfigurationStatus(),
  });
}
