import { NextResponse } from "next/server";
import { z } from "zod";
import {
  mutateLocalWorkspace,
  readLocalWorkspaceState,
  type LocalMutationAction,
} from "@/lib/services/local-store";
import {
  createBoardSchema,
  createCommentSchema,
  createGroupSchema,
  createTaskSchema,
  inviteMemberSchema,
  updateBoardSchema,
  updateGroupSchema,
  updateMemberSchema,
  updateTaskSchema,
} from "@/lib/validations/schemas";

const mutationSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("create_board"), payload: createBoardSchema }),
  z.object({ type: z.literal("update_board"), payload: updateBoardSchema }),
  z.object({ type: z.literal("delete_board"), payload: z.object({ id: z.string().min(1) }) }),
  z.object({ type: z.literal("create_group"), payload: createGroupSchema }),
  z.object({ type: z.literal("update_group"), payload: updateGroupSchema }),
  z.object({ type: z.literal("delete_group"), payload: z.object({ id: z.string().min(1) }) }),
  z.object({ type: z.literal("create_task"), payload: createTaskSchema }),
  z.object({ type: z.literal("update_task"), payload: updateTaskSchema }),
  z.object({ type: z.literal("delete_task"), payload: z.object({ id: z.string().min(1) }) }),
  z.object({ type: z.literal("create_comment"), payload: createCommentSchema }),
  z.object({
    type: z.literal("add_attachment"),
    payload: z.object({
      taskId: z.string().min(1),
      fileName: z.string().min(1),
      filePath: z.string().min(1),
      mimeType: z.string().min(1),
      sizeBytes: z.number().int().min(0),
    }),
  }),
  z.object({ type: z.literal("delete_attachment"), payload: z.object({ id: z.string().min(1) }) }),
  z.object({
    type: z.literal("toggle_automation"),
    payload: z.object({ id: z.string().min(1), isEnabled: z.boolean() }),
  }),
  z.object({
    type: z.literal("create_automation"),
    payload: z.object({
      boardId: z.string().min(1),
      name: z.string().min(1),
      triggerType: z.enum(["status_changed", "task_created", "task_overdue"]),
      triggerStatus: z.enum(["not_started", "working_on_it", "done", "stuck", "on_hold"]).optional(),
      actionType: z.enum(["move_to_group", "notify_owner", "set_priority"]),
      targetGroupTitle: z.string().optional(),
    }),
  }),
  z.object({
    type: z.literal("mark_notification_read"),
    payload: z.object({ id: z.string().optional(), all: z.boolean().optional() }),
  }),
  z.object({ type: z.literal("invite_member"), payload: inviteMemberSchema }),
  z.object({ type: z.literal("update_member"), payload: updateMemberSchema }),
  z.object({
    type: z.literal("add_widget"),
    payload: z.object({
      widgetType: z.enum([
        "kpi_all",
        "kpi_in_progress",
        "kpi_stuck",
        "kpi_done",
        "chart_status",
        "chart_owner",
        "chart_priority",
        "chart_due_date",
        "list_overdue",
        "list_upcoming",
        "list_activity",
        "list_workload",
      ]),
      title: z.string().min(1),
      boardId: z.string().nullable().optional(),
    }),
  }),
  z.object({ type: z.literal("remove_widget"), payload: z.object({ id: z.string().min(1) }) }),
  z.object({
    type: z.literal("create_meeting"),
    payload: z.object({
      title: z.string().min(1),
      boardId: z.string().nullable().optional(),
      durationMinutes: z.number().int().min(1).max(600),
      participants: z.array(z.string()),
      summary: z.string().min(1),
      actionItems: z.array(z.string()),
    }),
  }),
  z.object({
    type: z.literal("create_knowledge"),
    payload: z.object({
      title: z.string().min(1),
      category: z.string().min(1),
      content: z.string().min(1),
    }),
  }),
  z.object({
    type: z.literal("switch_user"),
    payload: z.object({ userId: z.string().min(1) }),
  }),
]);

export async function GET() {
  const state = await readLocalWorkspaceState();
  return NextResponse.json(state);
}

export async function POST(request: Request) {
  try {
    const raw = await request.json();
    const parsed = mutationSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid workspace action", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }
    const nextState = await mutateLocalWorkspace(parsed.data as LocalMutationAction);
    return NextResponse.json(nextState);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to update workspace" },
      { status: 500 },
    );
  }
}
