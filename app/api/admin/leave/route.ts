import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminProfile } from "@/lib/services/rbac-server";
import { leaveRecordSchema } from "@/lib/validations/schemas";

export async function POST(request: Request) {
  const auth = await requireAdminProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = leaveRecordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid leave record payload" },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: ws } = await admin.from("workspaces").select("id").limit(1).single();
  if (!ws) {
    return NextResponse.json({ error: "Workspace missing" }, { status: 404 });
  }

  const { data: leave, error } = await admin
    .from("leave_records")
    .upsert(
      {
        workspace_id: ws.id,
        employee_id: parsed.data.employeeId,
        leave_date: parsed.data.leaveDate,
        reason: parsed.data.reason,
        status: parsed.data.status,
        approved_by: auth.context.userId,
      },
      { onConflict: "employee_id,leave_date" },
    )
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (parsed.data.status === "approved") {
    await admin.from("daily_checkins").upsert(
      {
        workspace_id: ws.id,
        employee_id: parsed.data.employeeId,
        checkin_date: parsed.data.leaveDate,
        status: "on_leave",
        note: parsed.data.reason || "Approved leave recorded by administrator",
      },
      { onConflict: "employee_id,checkin_date" },
    );
  }

  return NextResponse.json({ ok: true, leave });
}
