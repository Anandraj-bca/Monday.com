import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  notifyAllActiveAdmins,
  requireAdminProfile,
  requireAuthenticatedProfile,
} from "@/lib/services/rbac-server";
import { createTaskSchema, updateTaskSchema } from "@/lib/validations/schemas";

export async function GET(request: Request) {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error, code: auth.code },
      { status: auth.status },
    );
  }

  const { searchParams } = new URL(request.url);
  const boardId = searchParams.get("boardId");
  const admin = createSupabaseAdminClient();

  let query = admin.from("tasks").select("*").order("position");
  if (boardId) query = query.eq("board_id", boardId);
  const { data: tasks, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (
    auth.context.profile.role === "admin" ||
    auth.context.profile.role === "super_admin"
  ) {
    return NextResponse.json({ tasks: tasks ?? [] });
  }

  const { data: memberships } = await admin
    .from("board_members")
    .select("board_id")
    .eq("user_id", auth.context.userId);
  const memberBoards = new Set((memberships ?? []).map((m) => m.board_id));

  const visibleTasks = (tasks ?? []).filter((t) => {
    const assignees = Array.isArray(t.assignee_ids) ? t.assignee_ids : [];
    return (
      t.owner_id === auth.context.userId ||
      t.created_by === auth.context.userId ||
      assignees.includes(auth.context.userId) ||
      memberBoards.has(t.board_id)
    );
  });

  return NextResponse.json({ tasks: visibleTasks });
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error, code: auth.code },
      { status: auth.status },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = createTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid task payload", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const isEmployee = auth.context.profile.role === "employee";
  if (isEmployee) {
    const assignsOtherOwner =
      parsed.data.ownerId && parsed.data.ownerId !== auth.context.userId;
    const assignsOtherMembers = parsed.data.assigneeIds.some(
      (id) => id !== auth.context.userId,
    );
    if (assignsOtherOwner || assignsOtherMembers) {
      return NextResponse.json(
        {
          error: "Employees cannot assign tasks to other employees.",
          code: "FORBIDDEN_ASSIGNMENT",
        },
        { status: 403 },
      );
    }
  }

  const effectiveOwnerId = isEmployee
    ? auth.context.userId
    : parsed.data.ownerId;
  const effectiveAssigneeIds = isEmployee
    ? [auth.context.userId]
    : parsed.data.assigneeIds.length > 0
      ? parsed.data.assigneeIds
      : effectiveOwnerId
        ? [effectiveOwnerId]
        : [];

  const admin = createSupabaseAdminClient();
  const { data: task, error } = await admin
    .from("tasks")
    .insert({
      board_id: parsed.data.boardId,
      group_id: parsed.data.groupId,
      title: parsed.data.title,
      description: parsed.data.description,
      owner_id: effectiveOwnerId,
      assignee_ids: effectiveAssigneeIds,
      status: parsed.data.status,
      priority: parsed.data.priority,
      due_date: parsed.data.dueDate,
      is_employee_created: isEmployee,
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

  const assigneeRows = Array.from(
    new Set([effectiveOwnerId, ...effectiveAssigneeIds].filter(Boolean) as string[]),
  ).map((profileId) => ({
    task_id: task.id,
    profile_id: profileId,
    assigned_by: auth.context.userId,
  }));

  if (assigneeRows.length > 0) {
    await admin.from("task_assignees").upsert(assigneeRows);
  }

  await admin.from("task_activity").insert({
    board_id: task.board_id,
    task_id: task.id,
    actor_id: auth.context.userId,
    action: "task_created",
    entity_type: "task",
    summary: `${auth.context.profile.fullName} created task "${task.title}"`,
  });

  if (isEmployee) {
    await notifyAllActiveAdmins({
      actorId: auth.context.userId,
      taskId: task.id,
      boardId: task.board_id,
      kind: "assigned",
      title: `Employee created task: "${task.title}"`,
      body: `${auth.context.profile.fullName} created a new task assigned to themselves.`,
    });
  } else if (effectiveOwnerId && effectiveOwnerId !== auth.context.userId) {
    await admin.from("notifications").insert({
      recipient_id: effectiveOwnerId,
      actor_id: auth.context.userId,
      task_id: task.id,
      board_id: task.board_id,
      kind: "assigned",
      title: `Assigned to "${task.title}"`,
      body: `${auth.context.profile.fullName} assigned you a new task.`,
    });
  }

  return NextResponse.json({ task });
}

export async function PATCH(request: Request) {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error, code: auth.code },
      { status: auth.status },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = updateTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid task update", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin
    .from("tasks")
    .select("*")
    .eq("id", parsed.data.id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  const isEmployee = auth.context.profile.role === "employee";
  if (isEmployee) {
    const existingAssignees = Array.isArray(existing.assignee_ids)
      ? existing.assignee_ids
      : [];
    const canTouchTask =
      existing.owner_id === auth.context.userId ||
      existing.created_by === auth.context.userId ||
      existingAssignees.includes(auth.context.userId);

    if (!canTouchTask) {
      return NextResponse.json(
        {
          error: "You do not have permission to modify another employee's task.",
          code: "FORBIDDEN_TASK_ACCESS",
        },
        { status: 403 },
      );
    }

    const assignsOtherOwner =
      parsed.data.ownerId !== undefined &&
      parsed.data.ownerId !== existing.owner_id &&
      parsed.data.ownerId !== auth.context.userId;
    const assignsOtherMembers =
      parsed.data.assigneeIds !== undefined &&
      parsed.data.assigneeIds.some((id) => id !== auth.context.userId);

    if (assignsOtherOwner || assignsOtherMembers) {
      return NextResponse.json(
        {
          error: "Employees cannot assign or reassign tasks to other employees.",
          code: "FORBIDDEN_ASSIGNMENT",
        },
        { status: 403 },
      );
    }
  }

  const now = new Date().toISOString();
  const updates: Record<string, unknown> = { updated_by: auth.context.userId };
  if (parsed.data.groupId !== undefined) updates.group_id = parsed.data.groupId;
  if (parsed.data.title !== undefined) updates.title = parsed.data.title;
  if (parsed.data.description !== undefined)
    updates.description = parsed.data.description;
  if (parsed.data.ownerId !== undefined) updates.owner_id = parsed.data.ownerId;
  if (parsed.data.assigneeIds !== undefined)
    updates.assignee_ids = parsed.data.assigneeIds;
  if (parsed.data.status !== undefined) updates.status = parsed.data.status;
  if (parsed.data.priority !== undefined)
    updates.priority = parsed.data.priority;
  if (parsed.data.dueDate !== undefined) updates.due_date = parsed.data.dueDate;
  if (parsed.data.position !== undefined)
    updates.position = parsed.data.position;

  const markedDoneNow =
    parsed.data.status === "done" && existing.status !== "done";
  const movedOffDone =
    parsed.data.status !== undefined &&
    parsed.data.status !== "done" &&
    existing.status === "done";

  if (markedDoneNow) {
    updates.completed_at = now;
    updates.completed_by = auth.context.userId;
    updates.approval_status = isEmployee ? "pending_review" : "approved";
    if (!isEmployee) {
      updates.approved_at = now;
      updates.approved_by = auth.context.userId;
    }
  } else if (movedOffDone) {
    updates.approval_status = "none";
    updates.approved_at = null;
    updates.approved_by = null;
  }

  const { data: task, error } = await admin
    .from("tasks")
    .update(updates)
    .eq("id", parsed.data.id)
    .select()
    .single();

  if (error || !task) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to update task" },
      { status: 500 },
    );
  }

  if (
    !isEmployee &&
    (parsed.data.ownerId !== undefined || parsed.data.assigneeIds !== undefined)
  ) {
    await admin.from("task_assignees").delete().eq("task_id", task.id);
    const nextIds = Array.from(
      new Set(
        [
          task.owner_id,
          ...(Array.isArray(task.assignee_ids) ? task.assignee_ids : []),
        ].filter(Boolean) as string[],
      ),
    );
    if (nextIds.length > 0) {
      await admin
        .from("task_assignees")
        .upsert(
          nextIds.map((profileId) => ({
            task_id: task.id,
            profile_id: profileId,
            assigned_by: auth.context.userId,
          })),
        );
    }
    if (
      parsed.data.ownerId &&
      parsed.data.ownerId !== existing.owner_id &&
      parsed.data.ownerId !== auth.context.userId
    ) {
      await admin.from("notifications").insert({
        recipient_id: parsed.data.ownerId,
        actor_id: auth.context.userId,
        task_id: task.id,
        board_id: task.board_id,
        kind: "assigned",
        title: `Assigned to "${task.title}"`,
        body: `${auth.context.profile.fullName} assigned you this task.`,
      });
    }
  }

  await admin.from("task_activity").insert({
    board_id: task.board_id,
    task_id: task.id,
    actor_id: auth.context.userId,
    action: markedDoneNow ? "task_completed" : "task_updated",
    entity_type: "task",
    summary: markedDoneNow
      ? `${auth.context.profile.fullName} marked "${task.title}" as Done`
      : `${auth.context.profile.fullName} updated "${task.title}"`,
  });

  if (markedDoneNow && isEmployee) {
    await notifyAllActiveAdmins({
      actorId: auth.context.userId,
      taskId: task.id,
      boardId: task.board_id,
      kind: "updated",
      title: `Task completed (pending verification): "${task.title}"`,
      body: `${auth.context.profile.fullName} marked "${task.title}" Done. Review in Admin Panel.`,
    });

    const { data: userTasks } = await admin.from("tasks").select("id, status, owner_id, assignee_ids");
    const assignedToEmployee = (userTasks ?? []).filter((row) => {
      const assignees = Array.isArray(row.assignee_ids) ? row.assignee_ids : [];
      return (
        row.owner_id === auth.context.userId ||
        assignees.includes(auth.context.userId)
      );
    });
    if (
      assignedToEmployee.length > 0 &&
      assignedToEmployee.every((row) => row.status === "done")
    ) {
      await notifyAllActiveAdmins({
        actorId: auth.context.userId,
        boardId: task.board_id,
        kind: "updated",
        title: `All assigned work completed by ${auth.context.profile.fullName}`,
        body: `${auth.context.profile.fullName} has completed all ${assignedToEmployee.length} assigned tasks.`,
      });
    }
  }

  return NextResponse.json({ task });
}

export async function DELETE(request: Request) {
  const auth = await requireAdminProfile();
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error, code: auth.code },
      { status: auth.status },
    );
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Task id required" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("tasks").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ deleted: true });
}
