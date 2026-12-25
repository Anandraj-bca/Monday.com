import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { notifyAllActiveAdmins, requireAdminProfile } from "@/lib/services/rbac-server";
import { toIsoDateOnly } from "@/lib/utils/dates";

export async function POST() {
  const auth = await requireAdminProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const admin = createSupabaseAdminClient();
  const today = toIsoDateOnly(new Date());

  const [{ data: settings }, { data: employees }, { data: checkins }, { data: leaves }] =
    await Promise.all([
      admin.from("workspace_settings").select("*").limit(1).maybeSingle(),
      admin
        .from("profiles")
        .select("id, full_name, role, account_status, is_active")
        .eq("role", "employee")
        .eq("is_active", true),
      admin.from("daily_checkins").select("employee_id").eq("checkin_date", today),
      admin
        .from("leave_records")
        .select("employee_id")
        .eq("leave_date", today)
        .eq("status", "approved"),
    ]);

  const checkedInIds = new Set((checkins ?? []).map((c) => c.employee_id));
  const onLeaveIds = new Set((leaves ?? []).map((l) => l.employee_id));

  const missingEmployees = (employees ?? []).filter(
    (e) =>
      (!e.account_status || e.account_status === "active") &&
      !checkedInIds.has(e.id) &&
      !onLeaveIds.has(e.id),
  );

  if (missingEmployees.length > 0) {
    await notifyAllActiveAdmins({
      actorId: auth.context.userId,
      kind: "deadline",
      title: `Missing daily check-in (${missingEmployees.length})`,
      body: `Missing check-in past ${settings?.checkin_deadline_time ?? "10:30:00"}: ${missingEmployees
        .map((m) => m.full_name)
        .join(", ")}`,
    });
  }

  return NextResponse.json({
    ok: true,
    date: today,
    deadline: settings?.checkin_deadline_time ?? "10:30:00",
    missingCount: missingEmployees.length,
    missingEmployees: missingEmployees.map((m) => ({
      id: m.id,
      fullName: m.full_name,
    })),
  });
}
