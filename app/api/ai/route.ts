import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { executeWorkspaceAiAction } from "@/lib/services/ai-service";
import { requireAuthenticatedProfile } from "@/lib/services/rbac-server";
import { getAiConfigurationStatus } from "@/lib/supabase/config";
import { aiRequestSchema } from "@/lib/validations/schemas";
import type { WorkspaceState } from "@/types/domain";

export async function GET() {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error, code: auth.code },
      { status: auth.status },
    );
  }
  return NextResponse.json(getAiConfigurationStatus());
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
  const parsed = aiRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid AI request payload", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const [wsRes, profilesRes, boardsRes, tasksRes, commentsRes, membersRes] =
    await Promise.all([
      admin.from("workspaces").select("*").limit(1),
      admin.from("profiles").select("*"),
      admin.from("boards").select("*"),
      admin.from("tasks").select("*"),
      admin.from("task_comments").select("*"),
      admin.from("board_members").select("board_id").eq("user_id", auth.context.userId),
    ]);

  const isAdmin =
    auth.context.profile.role === "admin" ||
    auth.context.profile.role === "super_admin";
  const memberBoardIds = new Set((membersRes.data ?? []).map((m) => m.board_id));

  const visibleTasks = (tasksRes.data ?? []).filter((t: Record<string, unknown>) => {
    if (isAdmin) return true;
    const assignees = Array.isArray(t.assignee_ids) ? (t.assignee_ids as string[]) : [];
    return (
      t.owner_id === auth.context.userId ||
      t.created_by === auth.context.userId ||
      assignees.includes(auth.context.userId) ||
      memberBoardIds.has(String(t.board_id))
    );
  });

  const visibleTaskIds = new Set(visibleTasks.map((t: Record<string, unknown>) => String(t.id)));
  const allowedBoardIds = new Set([
    ...memberBoardIds,
    ...visibleTasks.map((t: Record<string, unknown>) => String(t.board_id)),
  ]);

  const state: WorkspaceState = {
    workspace: {
      id: wsRes.data?.[0]?.id ?? "",
      name: wsRes.data?.[0]?.name ?? "Main workspace",
      slug: wsRes.data?.[0]?.slug ?? "main-workspace",
      description: wsRes.data?.[0]?.description ?? "",
      createdAt: wsRes.data?.[0]?.created_at ?? new Date().toISOString(),
    },
    settings: {
      workspaceId: wsRes.data?.[0]?.id ?? "",
      maxActiveAdmins: 5,
      checkinDeadlineTime: "10:30",
      workingDays: [1, 2, 3, 4, 5],
      timezone: "Asia/Kolkata",
    },
    departments: [],
    profiles: (profilesRes.data ?? [])
      .filter((p: Record<string, unknown>) => isAdmin || String(p.id) === auth.context.userId)
      .map((p: Record<string, unknown>) => ({
        id: String(p.id),
        fullName: String(p.full_name),
        email: String(p.email),
        avatarUrl: null,
        avatarColor: String(p.avatar_color ?? "#0073ea"),
        department: String(p.department ?? "Operations"),
        departmentId: (p.department_id as string | null) ?? null,
        designation: String(p.designation ?? "Employee"),
        role:
          p.role === "super_admin"
            ? "super_admin"
            : p.role === "admin"
              ? "admin"
              : "employee",
        accountStatus: (p.account_status as WorkspaceState["profiles"][number]["accountStatus"]) ?? "active",
        isActive: Boolean(p.is_active ?? true),
        joinedAt: String(p.joined_at ?? p.created_at ?? ""),
        createdAt: String(p.created_at ?? ""),
      })),
    invitations: [],
    boards: (boardsRes.data ?? [])
      .filter((b: Record<string, unknown>) => isAdmin || allowedBoardIds.has(String(b.id)))
      .map((b: Record<string, unknown>) => ({
        id: String(b.id),
        workspaceId: String(b.workspace_id),
        name: String(b.name),
        description: String(b.description ?? ""),
        color: String(b.color ?? "#0073ea"),
        isFavorite: Boolean(b.is_favorite),
        activeView: (b.active_view as "table" | "kanban") ?? "table",
        visibleColumns: ["owner", "status", "dueDate", "lastUpdated", "files", "priority"],
        createdBy: String(b.created_by ?? ""),
        position: Number(b.position ?? 0),
        createdAt: String(b.created_at ?? ""),
        updatedAt: String(b.updated_at ?? ""),
      })),
    groups: [],
    tasks: visibleTasks.map((t: Record<string, unknown>) => ({
      id: String(t.id),
      boardId: String(t.board_id),
      groupId: String(t.group_id),
      title: String(t.title),
      description: String(t.description ?? ""),
      ownerId: (t.owner_id as string | null) ?? null,
      assigneeIds: Array.isArray(t.assignee_ids) ? (t.assignee_ids as string[]) : [],
      status: t.status as WorkspaceState["tasks"][number]["status"],
      priority: t.priority as WorkspaceState["tasks"][number]["priority"],
      dueDate: (t.due_date as string | null) ?? null,
      completedAt: (t.completed_at as string | null) ?? null,
      completedBy: (t.completed_by as string | null) ?? null,
      approvalStatus: (t.approval_status as WorkspaceState["tasks"][number]["approvalStatus"]) ?? "none",
      approvedAt: (t.approved_at as string | null) ?? null,
      approvedBy: (t.approved_by as string | null) ?? null,
      approvalNote: String(t.approval_note ?? ""),
      isEmployeeCreated: Boolean(t.is_employee_created),
      position: Number(t.position ?? 0),
      createdBy: String(t.created_by ?? ""),
      updatedBy: String(t.updated_by ?? ""),
      createdAt: String(t.created_at ?? ""),
      updatedAt: String(t.updated_at ?? ""),
    })),
    attachments: [],
    comments: (commentsRes.data ?? [])
      .filter((c: Record<string, unknown>) => visibleTaskIds.has(String(c.task_id)))
      .map((c: Record<string, unknown>) => ({
        id: String(c.id),
        taskId: String(c.task_id),
        authorId: String(c.author_id ?? ""),
        body: String(c.body),
        createdAt: String(c.created_at ?? ""),
      })),
    activities: [],
    checkins: [],
    leaveRecords: [],
    automations: [],
    notifications: [],
    widgets: [],
    meetings: [],
    knowledgeFiles: [],
    currentUserId: auth.context.userId,
    persistenceMode: "supabase",
  };

  const result = await executeWorkspaceAiAction({
    action: parsed.data.action,
    prompt: parsed.data.prompt,
    state,
    boardId: parsed.data.boardId,
    taskId: parsed.data.taskId,
  });

  return NextResponse.json(result);
}
