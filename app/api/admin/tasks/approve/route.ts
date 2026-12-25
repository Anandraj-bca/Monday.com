import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminProfile } from "@/lib/services/rbac-server";
import { taskApprovalActionSchema } from "@/lib/validations/schemas";

export async function POST(request: Request) {
  const auth = await requireAdminProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = taskApprovalActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid task approval payload" },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: task } = await admin
    .from("tasks")
    .select("*")
    .eq("id", parsed.data.taskId)
    .maybeSingle();

  if (!task) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  const now = new Date().toISOString();
  const updates: Record<string, unknown> = {
    updated_by: auth.context.userId,
  };
  let summary = "";
  let notifTitle = "";
  let notifBody = "";

  if (parsed.data.action === "confirm") {
    updates.status = "done";
    updates.completed_at = task.completed_at ?? now;
    updates.completed_by = task.completed_by ?? task.owner_id ?? auth.context.userId;
    updates.approval_status = "approved";
    updates.approved_at = now;
    updates.approved_by = auth.context.userId;
    updates.approval_note = parsed.data.note;
    summary = `${auth.context.profile.fullName} confirmed completion of "${task.title}"`;
    notifTitle = `Completion confirmed: "${task.title}"`;
    notifBody = `${auth.context.profile.fullName} approved your completed work.`;
  } else if (parsed.data.action === "reopen") {
    updates.status = "working_on_it";
    updates.approval_status = "none";
    updates.approved_at = null;
    updates.approved_by = null;
    updates.approval_note = parsed.data.note;
    summary = `${auth.context.profile.fullName} reopened "${task.title}"`;
    notifTitle = `Task reopened: "${task.title}"`;
    notifBody = `${auth.context.profile.fullName} reopened this task.`;
  } else {
    updates.status = "working_on_it";
    updates.approval_status = "changes_requested";
    updates.approved_at = null;
    updates.approved_by = auth.context.userId;
    updates.approval_note = parsed.data.note;
    summary = `${auth.context.profile.fullName} requested changes on "${task.title}"`;
    notifTitle = `Changes requested on "${task.title}"`;
    notifBody = parsed.data.note || "Administrator requested revisions on this task.";
  }

  const { data: updated, error: updErr } = await admin
    .from("tasks")
    .update(updates)
    .eq("id", task.id)
    .select()
    .single();

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 500 });
  }

  if (parsed.data.note) {
    await admin.from("task_comments").insert({
      task_id: task.id,
      author_id: auth.context.userId,
      body: `[Admin Review — ${parsed.data.action.replace("_", " ")}] ${parsed.data.note}`,
    });
  }

  await admin.from("task_activity").insert({
    board_id: task.board_id,
    task_id: task.id,
    actor_id: auth.context.userId,
    action: `task_${parsed.data.action}`,
    entity_type: "task",
    summary,
  });

  if (task.owner_id && task.owner_id !== auth.context.userId) {
    await admin.from("notifications").insert({
      recipient_id: task.owner_id,
      actor_id: auth.context.userId,
      task_id: task.id,
      board_id: task.board_id,
      kind: "updated",
      title: notifTitle,
      body: notifBody,
    });
  }

  return NextResponse.json({ ok: true, task: updated });
}
