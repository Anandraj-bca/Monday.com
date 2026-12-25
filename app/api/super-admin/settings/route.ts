import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  logRoleChangeAudit,
  requireSuperAdminProfile,
} from "@/lib/services/rbac-server";
import { updateWorkspaceSettingsSchema } from "@/lib/validations/schemas";

export async function PATCH(request: Request) {
  const auth = await requireSuperAdminProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = updateWorkspaceSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid settings payload" },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: ws } = await admin.from("workspaces").select("id").limit(1).single();
  if (!ws) {
    return NextResponse.json({ error: "Workspace missing" }, { status: 404 });
  }

  const updates: Record<string, unknown> = {
    max_active_admins: parsed.data.maxActiveAdmins,
    updated_at: new Date().toISOString(),
  };
  if (parsed.data.checkinDeadlineTime) {
    updates.checkin_deadline_time = parsed.data.checkinDeadlineTime;
  }

  const { data: settings, error } = await admin
    .from("workspace_settings")
    .upsert({ workspace_id: ws.id, ...updates }, { onConflict: "workspace_id" })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await logRoleChangeAudit({
    actorId: auth.context.userId,
    actorEmail: auth.context.email,
    targetEmail: "workspace_settings",
    action: "admin_limit_updated",
    details: `${auth.context.profile.fullName} updated maximum active Admin limit to ${parsed.data.maxActiveAdmins}`,
  });

  return NextResponse.json({ ok: true, settings });
}
