import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  AppNotification,
  Board,
  BoardAutomation,
  BoardColumnKey,
  BoardViewMode,
  DashboardWidget,
  EmployeeProfile,
  KnowledgeFile,
  MeetingRecording,
  TaskActivity,
  TaskAttachment,
  TaskComment,
  TaskGroup,
  TaskItem,
  TaskPriority,
  TaskStatus,
  TeamInvitation,
  Workspace,
  WorkspaceState,
} from "@/types/domain";

const DEFAULT_COLUMNS: BoardColumnKey[] = [
  "owner",
  "status",
  "dueDate",
  "lastUpdated",
  "files",
];

const AVATAR_PALETTE = ["#0073ea", "#00c875", "#fdab3d", "#9d50dd", "#df2f4a"];

function pickColor(seed: string): string {
  let sum = 0;
  for (let i = 0; i < seed.length; i += 1) sum += seed.charCodeAt(i);
  return AVATAR_PALETTE[sum % AVATAR_PALETTE.length];
}

export async function fetchSupabaseWorkspaceState(): Promise<WorkspaceState> {
  const supabase = createSupabaseBrowserClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [
    workspacesRes,
    profilesRes,
    invitationsRes,
    boardsRes,
    groupsRes,
    tasksRes,
    attachmentsRes,
    commentsRes,
    activitiesRes,
    automationsRes,
    notificationsRes,
    widgetsRes,
    meetingsRes,
    knowledgeRes,
  ] = await Promise.all([
    supabase.from("workspaces").select("*").limit(1),
    supabase.from("profiles").select("*").order("created_at"),
    supabase.from("team_invitations").select("*").order("created_at", { ascending: false }),
    supabase.from("boards").select("*").order("position"),
    supabase.from("task_groups").select("*").order("position"),
    supabase.from("tasks").select("*").order("position"),
    supabase.from("task_attachments").select("*").order("created_at"),
    supabase.from("task_comments").select("*").order("created_at"),
    supabase.from("task_activity").select("*").order("created_at", { ascending: false }).limit(120),
    supabase.from("board_automations").select("*").order("created_at"),
    supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(60),
    supabase.from("dashboard_widgets").select("*").order("position"),
    supabase.from("meeting_recordings").select("*").order("recorded_at", { ascending: false }),
    supabase.from("knowledge_files").select("*").order("updated_at", { ascending: false }),
  ]);

  const wsRow = workspacesRes.data?.[0];
  const workspace: Workspace = wsRow
    ? {
        id: wsRow.id,
        name: wsRow.name,
        slug: wsRow.slug,
        description: wsRow.description ?? "",
        createdAt: wsRow.created_at,
      }
    : {
        id: "11111111-1111-4111-8111-111111111111",
        name: "Main workspace",
        slug: "main-workspace",
        description: "Primary Vimi Magic workspace",
        createdAt: new Date().toISOString(),
      };

  const profiles: EmployeeProfile[] = (profilesRes.data ?? []).map((p: Record<string, unknown>) => ({
    id: String(p.id),
    fullName: String(p.full_name ?? "Team Member"),
    email: String(p.email ?? ""),
    avatarUrl: (p.avatar_url as string | null) ?? null,
    avatarColor: String(p.avatar_color ?? pickColor(String(p.id))),
    department: String(p.department ?? "Operations"),
    designation: String(p.designation ?? "Team Member"),
    role: (p.role as EmployeeProfile["role"]) ?? "member",
    isActive: Boolean(p.is_active ?? true),
    createdAt: String(p.created_at ?? new Date().toISOString()),
  }));

  const invitations: TeamInvitation[] = (invitationsRes.data ?? []).map(
    (inv: Record<string, unknown>) => ({
      id: String(inv.id),
      workspaceId: String(inv.workspace_id),
      email: String(inv.email),
      fullName: String(inv.full_name),
      department: String(inv.department ?? "Operations"),
      designation: String(inv.designation ?? "Team Member"),
      role: (inv.role as TeamInvitation["role"]) ?? "member",
      status: (inv.status as TeamInvitation["status"]) ?? "pending",
      invitedBy: String(inv.invited_by ?? ""),
      createdAt: String(inv.created_at ?? new Date().toISOString()),
    }),
  );

  const boards: Board[] = (boardsRes.data ?? []).map((b: Record<string, unknown>) => ({
    id: String(b.id),
    workspaceId: String(b.workspace_id),
    name: String(b.name),
    description: String(b.description ?? ""),
    color: String(b.color ?? "#0073ea"),
    isFavorite: Boolean(b.is_favorite),
    activeView: (b.active_view as BoardViewMode) ?? "table",
    visibleColumns: Array.isArray(b.visible_columns)
      ? (b.visible_columns as BoardColumnKey[])
      : DEFAULT_COLUMNS,
    createdBy: String(b.created_by ?? ""),
    position: Number(b.position ?? 0),
    createdAt: String(b.created_at ?? new Date().toISOString()),
    updatedAt: String(b.updated_at ?? new Date().toISOString()),
  }));

  const groups: TaskGroup[] = (groupsRes.data ?? []).map((g: Record<string, unknown>) => ({
    id: String(g.id),
    boardId: String(g.board_id),
    title: String(g.title),
    color: String(g.color ?? "#0073ea"),
    position: Number(g.position ?? 0),
    isCollapsed: Boolean(g.is_collapsed),
  }));

  const tasks: TaskItem[] = (tasksRes.data ?? []).map((t: Record<string, unknown>) => ({
    id: String(t.id),
    boardId: String(t.board_id),
    groupId: String(t.group_id),
    title: String(t.title),
    description: String(t.description ?? ""),
    ownerId: (t.owner_id as string | null) ?? null,
    assigneeIds: Array.isArray(t.assignee_ids) ? (t.assignee_ids as string[]) : [],
    status: (t.status as TaskStatus) ?? "not_started",
    priority: (t.priority as TaskPriority) ?? "medium",
    dueDate: (t.due_date as string | null) ?? null,
    position: Number(t.position ?? 0),
    createdBy: String(t.created_by ?? ""),
    updatedBy: String(t.updated_by ?? ""),
    createdAt: String(t.created_at ?? new Date().toISOString()),
    updatedAt: String(t.updated_at ?? new Date().toISOString()),
  }));

  const attachments: TaskAttachment[] = (attachmentsRes.data ?? []).map(
    (a: Record<string, unknown>) => ({
      id: String(a.id),
      taskId: String(a.task_id),
      fileName: String(a.file_name),
      filePath: `/api/uploads?path=${encodeURIComponent(String(a.file_path))}`,
      mimeType: String(a.mime_type ?? "application/octet-stream"),
      sizeBytes: Number(a.size_bytes ?? 0),
      uploadedBy: String(a.uploaded_by ?? ""),
      createdAt: String(a.created_at ?? new Date().toISOString()),
    }),
  );

  const comments: TaskComment[] = (commentsRes.data ?? []).map(
    (c: Record<string, unknown>) => ({
      id: String(c.id),
      taskId: String(c.task_id),
      authorId: String(c.author_id ?? ""),
      body: String(c.body),
      createdAt: String(c.created_at ?? new Date().toISOString()),
    }),
  );

  const activities: TaskActivity[] = (activitiesRes.data ?? []).map(
    (act: Record<string, unknown>) => ({
      id: String(act.id),
      boardId: String(act.board_id),
      taskId: (act.task_id as string | null) ?? null,
      actorId: String(act.actor_id ?? ""),
      action: String(act.action),
      fieldName: (act.field_name as string | null) ?? null,
      oldValue: (act.old_value as string | null) ?? null,
      newValue: (act.new_value as string | null) ?? null,
      summary: String(act.summary),
      createdAt: String(act.created_at ?? new Date().toISOString()),
    }),
  );

  const automations: BoardAutomation[] = (automationsRes.data ?? []).map(
    (au: Record<string, unknown>) => ({
      id: String(au.id),
      boardId: String(au.board_id),
      name: String(au.name),
      triggerType: au.trigger_type as BoardAutomation["triggerType"],
      triggerStatus: (au.trigger_status as TaskStatus | undefined) ?? undefined,
      actionType: au.action_type as BoardAutomation["actionType"],
      targetGroupTitle: (au.target_group_title as string | undefined) ?? undefined,
      isEnabled: Boolean(au.is_enabled),
      createdAt: String(au.created_at ?? new Date().toISOString()),
    }),
  );

  const notifications: AppNotification[] = (notificationsRes.data ?? []).map(
    (n: Record<string, unknown>) => ({
      id: String(n.id),
      recipientId: String(n.recipient_id),
      actorId: String(n.actor_id ?? ""),
      taskId: (n.task_id as string | null) ?? null,
      boardId: (n.board_id as string | null) ?? null,
      kind: (n.kind as AppNotification["kind"]) ?? "updated",
      title: String(n.title),
      body: String(n.body ?? ""),
      isRead: Boolean(n.is_read),
      createdAt: String(n.created_at ?? new Date().toISOString()),
    }),
  );

  const widgets: DashboardWidget[] = (widgetsRes.data ?? []).map(
    (w: Record<string, unknown>) => ({
      id: String(w.id),
      workspaceId: String(w.workspace_id),
      boardId: (w.board_id as string | null) ?? null,
      widgetType: w.widget_type as DashboardWidget["widgetType"],
      title: String(w.title),
      span: (Number(w.span ?? 1) as 1 | 2 | 4),
      position: Number(w.position ?? 0),
    }),
  );

  const meetings: MeetingRecording[] = (meetingsRes.data ?? []).map(
    (m: Record<string, unknown>) => ({
      id: String(m.id),
      workspaceId: String(m.workspace_id),
      boardId: (m.board_id as string | null) ?? null,
      title: String(m.title),
      recordedAt: String(m.recorded_at ?? new Date().toISOString()),
      durationMinutes: Number(m.duration_minutes ?? 30),
      participants: Array.isArray(m.participants) ? (m.participants as string[]) : [],
      summary: String(m.summary ?? ""),
      actionItems: Array.isArray(m.action_items) ? (m.action_items as string[]) : [],
      recordingUrl: (m.recording_url as string | null) ?? null,
    }),
  );

  const knowledgeFiles: KnowledgeFile[] = (knowledgeRes.data ?? []).map(
    (k: Record<string, unknown>) => ({
      id: String(k.id),
      workspaceId: String(k.workspace_id),
      title: String(k.title),
      category: String(k.category ?? "General"),
      content: String(k.content ?? ""),
      fileName: (k.file_name as string | null) ?? null,
      filePath: (k.file_path as string | null) ?? null,
      authorId: String(k.author_id ?? ""),
      updatedAt: String(k.updated_at ?? new Date().toISOString()),
    }),
  );

  return {
    workspace,
    profiles,
    invitations,
    boards,
    groups,
    tasks,
    attachments,
    comments,
    activities,
    automations,
    notifications,
    widgets,
    meetings,
    knowledgeFiles,
    currentUserId: user?.id ?? profiles[0]?.id ?? "",
    persistenceMode: "supabase",
  };
}
