import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminProfile } from "@/lib/services/rbac-server";
import { reviewActionItemSchema } from "@/lib/validations/meetings";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; itemId: string }> },
) {
  const auth = await requireAdminProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = reviewActionItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid action item review payload" },
      { status: 400 },
    );
  }

  const { id: meetingId, itemId } = await context.params;
  const admin = createSupabaseAdminClient();

  const { data: item } = await admin
    .from("meeting_action_items")
    .select("*")
    .eq("id", itemId)
    .eq("meeting_id", meetingId)
    .maybeSingle();

  if (!item) {
    return NextResponse.json({ error: "Action item not found" }, { status: 404 });
  }

  if (parsed.data.action === "reject") {
    const { data: rejected, error } = await admin
      .from("meeting_action_items")
      .update({
        approval_status: "rejected",
        approved_by: auth.context.userId,
        approved_at: new Date().toISOString(),
      })
      .eq("id", itemId)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await admin.from("meeting_audit_logs").insert({
      meeting_id: meetingId,
      actor_id: auth.context.userId,
      action: "action_item_rejected",
      details: `${auth.context.profile.fullName} rejected action item "${item.title}"`,
    });

    return NextResponse.json({ ok: true, actionItem: rejected });
  }

  // Approve -> create real task inside existing Vimi board
  let targetBoardId = parsed.data.boardId ?? item.board_id;
  if (!targetBoardId) {
    const { data: firstBoard } = await admin
      .from("boards")
      .select("id")
      .order("position")
      .limit(1)
      .single();
    targetBoardId = firstBoard?.id ?? null;
  }

  if (!targetBoardId) {
    return NextResponse.json(
      { error: "Select a destination board to create this task." },
      { status: 400 },
    );
  }

  let targetGroupId = parsed.data.groupId ?? item.group_id;
  if (!targetGroupId) {
    const { data: firstGroup } = await admin
      .from("task_groups")
      .select("id")
      .eq("board_id", targetBoardId)
      .order("position")
      .limit(1)
      .single();
    targetGroupId = firstGroup?.id ?? null;
  }

  if (!targetGroupId) {
    return NextResponse.json(
      { error: "Target board has no task groups." },
      { status: 400 },
    );
  }

  const finalTitle = parsed.data.title ?? item.title;
  const finalDescription = [
    parsed.data.description ?? item.description,
    `\n\n[Source Meeting ID: ${meetingId}]`,
  ]
    .join("")
    .trim();
  const finalOwnerId =
    parsed.data.ownerId !== undefined
      ? parsed.data.ownerId
      : (item.suggested_owner_id ?? null);
  const finalPriority = parsed.data.priority ?? item.suggested_priority ?? "medium";
  const finalDueDate =
    parsed.data.dueDate !== undefined
      ? parsed.data.dueDate
      : (item.suggested_due_date ?? null);

  const { data: task, error: taskErr } = await admin
    .from("tasks")
    .insert({
      board_id: targetBoardId,
      group_id: targetGroupId,
      title: finalTitle,
      description: finalDescription,
      owner_id: finalOwnerId,
      assignee_ids: finalOwnerId ? [finalOwnerId] : [],
      status: "not_started",
      priority: finalPriority,
      due_date: finalDueDate,
      created_by: auth.context.userId,
      updated_by: auth.context.userId,
    })
    .select()
    .single();

  if (taskErr || !task) {
    return NextResponse.json(
      { error: taskErr?.message ?? "Failed to create task from meeting action item." },
      { status: 500 },
    );
  }

  if (finalOwnerId) {
    await admin.from("task_assignees").upsert({
      task_id: task.id,
      profile_id: finalOwnerId,
      assigned_by: auth.context.userId,
    });
    await admin.from("notifications").insert({
      recipient_id: finalOwnerId,
      actor_id: auth.context.userId,
      task_id: task.id,
      board_id: targetBoardId,
      kind: "assigned",
      title: `Assigned from meeting: "${task.title}"`,
      body: `${auth.context.profile.fullName} approved a meeting action item and assigned it to you.`,
    });
  }

  const { data: updatedItem } = await admin
    .from("meeting_action_items")
    .update({
      approval_status: "approved",
      approved_by: auth.context.userId,
      approved_at: new Date().toISOString(),
      linked_task_id: task.id,
      board_id: targetBoardId,
      group_id: targetGroupId,
    })
    .eq("id", itemId)
    .select()
    .single();

  await Promise.all([
    admin.from("task_activity").insert({
      board_id: targetBoardId,
      task_id: task.id,
      actor_id: auth.context.userId,
      action: "task_created_from_meeting",
      entity_type: "task",
      summary: `${auth.context.profile.fullName} created task "${task.title}" from meeting intelligence`,
    }),
    admin.from("meeting_audit_logs").insert({
      meeting_id: meetingId,
      actor_id: auth.context.userId,
      action: "action_item_approved",
      details: `${auth.context.profile.fullName} approved "${finalTitle}" → created task ${task.id}`,
    }),
  ]);

  return NextResponse.json({ ok: true, actionItem: updatedItem, task });
}
