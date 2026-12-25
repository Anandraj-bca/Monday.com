import { NextResponse } from "next/server";
import {
  getAiConfigurationStatus,
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

export async function GET() {
  return NextResponse.json({
    ok: isSupabaseConfigured() && isServiceRoleConfigured(),
    product: "Vimi Workspace",
    organization: "Vimi Magic",
    persistenceMode: "supabase",
    supabaseConfigured: isSupabaseConfigured(),
    serviceRoleConfigured: isServiceRoleConfigured(),
    ai: getAiConfigurationStatus(),
  });
}
