import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireSuperAdminProfile } from "@/lib/services/rbac-server";

export async function GET() {
  const auth = await requireSuperAdminProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const admin = createSupabaseAdminClient();
  const [{ data: roleAudit }, { data: activity }] = await Promise.all([
    admin
      .from("role_change_audit")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("task_activity")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(150),
  ]);

  return NextResponse.json({
    ok: true,
    roleAudit: roleAudit ?? [],
    activity: activity ?? [],
  });
}
