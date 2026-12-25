import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  notifyAllActiveAdmins,
  requireAuthenticatedProfile,
} from "@/lib/services/rbac-server";
import { employeeSelfTaskSchema } from "@/lib/validations/schemas";

export async function POST(request: Request) {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  // Explicitly reject any attempt by an employee to assign tasks to someone else
  if (
    body &&
    typeof body === "object" &&
    (("ownerId" in body && body.ownerId && body.ownerId !== auth.context.userId) ||
      ("assigneeIds" in body &&
        Array.isArray(body.assigneeIds) &&
        body.assigneeIds.some((id: unknown) => id !== auth.context.userId)))
  ) {
    return NextResponse.json(
      {
        error: "Employees cannot assign tasks to other employees.",
        code: "FORBIDDEN_ASSIGNMENT",
      },
      { status: 403 },
    );
  }

  const parsed = employeeSelfTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid task payload" },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();

  let targetBoardId = parsed.data.boardId;
  if (!targetBoardId) {
    const { data: firstBoard } = await admin
      .from("boards")
      .select("id")
      .order("position")
      .limit(1)
      .single();
    if (!firstBoard) {
      return NextResponse.json({ error: "No workspace board found" }, { status: 404 });
    }
    targetBoardId = firstBoard.id;
  }

  const { data: group } = await admin
    .from("task_groups")
    .select("id")
    .eq("board_id", targetBoardId)
    .order("position")
    .limit(1)
    .single();

  if (!group) {
    return NextResponse.json(
      { error: "Target board has no task groups." },
      { status: 404 },
    );
  }

  const { data: task, error } = await admin
    .from("tasks")
    .insert({
      board_id: targetBoardId,
      group_id: group.id,
      title: parsed.data.title,
      description: parsed.data.description,
      owner_id: auth.context.userId,
      assignee_ids: [auth.context.userId],
      status: "not_started",
      priority: parsed.data.priority,
      due_date: parsed.data.dueDate,
      is_employee_created: true,
      created_by: auth.context.userId,
      updated_by: auth.context.userId,
    })
    .select()
    .single();

  if (error || !task) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create task" },
      { status: 500 },
    );
  }

  await admin.from("task_assignees").upsert({
    task_id: task.id,
    profile_id: auth.context.userId,
    assigned_by: auth.context.userId,
  });

  await admin.from("task_activity").insert({
    board_id: targetBoardId,
    task_id: task.id,
    actor_id: auth.context.userId,
    action: "employee_task_created",
    entity_type: "task",
    summary: `${auth.context.profile.fullName} added task "${task.title}"`,
  });

  await notifyAllActiveAdmins({
    actorId: auth.context.userId,
    taskId: task.id,
    boardId: targetBoardId,
    kind: "assigned",
    title: `New employee task: "${task.title}"`,
    body: `${auth.context.profile.fullName} created a task assigned to themselves.`,
  });

  return NextResponse.json({ ok: true, task });
}
