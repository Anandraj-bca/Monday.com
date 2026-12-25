import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  notifyAllActiveAdmins,
  requireAuthenticatedProfile,
} from "@/lib/services/rbac-server";
import { dailyCheckinSchema } from "@/lib/validations/schemas";
import { toIsoDateOnly } from "@/lib/utils/dates";

export async function POST(request: Request) {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = dailyCheckinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid daily check-in payload" },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const checkinDate = parsed.data.checkinDate ?? toIsoDateOnly(new Date());

  // Enforce: employees cannot mark On Leave without an approved leave record
  if (
    parsed.data.status === "on_leave" &&
    auth.context.profile.role !== "admin" &&
    auth.context.profile.role !== "super_admin"
  ) {
    const { data: leave } = await admin
      .from("leave_records")
      .select("id")
      .eq("employee_id", auth.context.userId)
      .eq("leave_date", checkinDate)
      .eq("status", "approved")
      .maybeSingle();

    if (!leave) {
      return NextResponse.json(
        {
          error:
            "On Leave status requires an approved leave record from an administrator.",
          code: "LEAVE_APPROVAL_REQUIRED",
        },
        { status: 403 },
      );
    }
  }

  const { data: ws } = await admin.from("workspaces").select("id").limit(1).single();
  if (!ws) {
    return NextResponse.json({ error: "Workspace missing" }, { status: 404 });
  }

  const { data: checkin, error } = await admin
    .from("daily_checkins")
    .upsert(
      {
        workspace_id: ws.id,
        employee_id: auth.context.userId,
        checkin_date: checkinDate,
        status: parsed.data.status,
        note: parsed.data.note,
      },
      { onConflict: "employee_id,checkin_date" },
    )
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (parsed.data.status === "no_work") {
    await notifyAllActiveAdmins({
      actorId: auth.context.userId,
      kind: "updated",
      title: `${auth.context.profile.fullName}: No Work Assigned`,
      body:
        parsed.data.note ||
        `${auth.context.profile.fullName} checked in as needing work allocated today.`,
    });
  } else if (parsed.data.status === "blocked") {
    await notifyAllActiveAdmins({
      actorId: auth.context.userId,
      kind: "overdue",
      title: `${auth.context.profile.fullName}: Blocked`,
      body:
        parsed.data.note ||
        `${auth.context.profile.fullName} needs instructions or approval.`,
    });
  }

  const { data: anyBoard } = await admin
    .from("boards")
    .select("id")
    .limit(1)
    .maybeSingle();
  if (anyBoard) {
    await admin.from("task_activity").insert({
      board_id: anyBoard.id,
      actor_id: auth.context.userId,
      action: "daily_checkin",
      entity_type: "checkin",
      new_value: parsed.data.status,
      summary: `${auth.context.profile.fullName} checked in (${parsed.data.status.replace("_", " ")})`,
    });
  }

  return NextResponse.json({ ok: true, checkin });
}
