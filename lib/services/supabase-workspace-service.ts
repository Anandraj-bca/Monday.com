import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  AccountStatus,
  AppNotification,
  Board,
  BoardAutomation,
  BoardColumnKey,
  BoardViewMode,
  DailyCheckin,
  DailyCheckinStatus,
  DashboardWidget,
  Department,
  EmployeeProfile,
  InvitationStatus,
  KnowledgeFile,
  LeaveRecord,
  MeetingRecording,
  TaskActivity,
  TaskApprovalStatus,
  TaskAttachment,
  TaskComment,
  TaskGroup,
  TaskItem,
  TaskPriority,
  TaskStatus,
  TeamInvitation,
  Workspace,
  WorkspaceSettings,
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

function normalizeRole(role: unknown): "super_admin" | "admin" | "employee" {
  if (role === "super_admin") return "super_admin";
  if (role === "admin") return "admin";
  return "employee";
}

function normalizeAccountStatus(row: Record<string, unknown>): AccountStatus {
  const status = row.account_status;
  if (
    status === "invited" ||
    status === "active" ||
    status === "inactive" ||
    status === "suspended"
  ) {
    return status;
  }
  return row.is_active === false ? "inactive" : "active";
}

export async function fetchSupabaseWorkspaceState(): Promise<WorkspaceState> {
  if (!isSupabaseConfigured()) {
    throw new Error(
      "Supabase authentication is not configured. Unauthenticated local workspace fallback is disabled.",
    );
  }

  const supabase = createSupabaseBrowserClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("UNAUTHENTICATED");
  }

  const [
    workspacesRes,
    settingsRes,
    departmentsRes,
    profilesRes,
    invitationsRes,
    boardsRes,
    groupsRes,
    tasksRes,
    attachmentsRes,
    commentsRes,
    activitiesRes,
    checkinsRes,
    leaveRes,
    automationsRes,
    notificationsRes,
    widgetsRes,
    meetingsRes,
    knowledgeRes,
  ] = await Promise.all([
    supabase.from("workspaces").select("*").limit(1),
    supabase.from("workspace_settings").select("*").limit(1),
    supabase.from("departments").select("*").order("name"),
    supabase.from("profiles").select("*").order("created_at"),
    supabase.from("team_invitations").select("*").order("created_at", { ascending: false }),
    supabase.from("boards").select("*").order("position"),
    supabase.from("task_groups").select("*").order("position"),
    supabase.from("tasks").select("*").order("position"),
    supabase.from("task_attachments").select("*").order("created_at"),
    supabase.from("task_comments").select("*").order("created_at"),
    supabase.from("task_activity").select("*").order("created_at", { ascending: false }).limit(120),
    supabase.from("daily_checkins").select("*").order("checkin_date", { ascending: false }),
    supabase.from("leave_records").select("*").order("leave_date", { ascending: false }),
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

  const settingsRow = settingsRes.data?.[0];
  const settings: WorkspaceSettings = {
    workspaceId: String(settingsRow?.workspace_id ?? workspace.id),
    maxActiveAdmins: Number(settingsRow?.max_active_admins ?? 5),
    checkinDeadlineTime: String(settingsRow?.checkin_deadline_time ?? "10:30"),
    workingDays: Array.isArray(settingsRow?.working_days)
      ? (settingsRow.working_days as number[])
      : [1, 2, 3, 4, 5],
    timezone: String(settingsRow?.timezone ?? "Asia/Kolkata"),
  };

  const departments: Department[] = (departmentsRes.data ?? []).map(
    (d: Record<string, unknown>) => ({
      id: String(d.id),
      workspaceId: String(d.workspace_id ?? workspace.id),
      name: String(d.name),
      description: String(d.description ?? ""),
    }),
  );

  const allProfiles: EmployeeProfile[] = (profilesRes.data ?? []).map(
    (p: Record<string, unknown>) => {
      const accountStatus = normalizeAccountStatus(p);
      return {
        id: String(p.id),
        fullName: String(p.full_name ?? "Team Member"),
        email: String(p.email ?? ""),
        avatarUrl: (p.avatar_url as string | null) ?? null,
        avatarColor: String(p.avatar_color ?? pickColor(String(p.id))),
        department: String(p.department ?? "Operations"),
        departmentId: (p.department_id as string | null) ?? null,
        designation: String(p.designation ?? "Employee"),
        role: normalizeRole(p.role),
        accountStatus,
        isActive: Boolean(p.is_active ?? accountStatus === "active") && accountStatus === "active",
        joinedAt: String(p.joined_at ?? p.created_at ?? new Date().toISOString()),
        createdAt: String(p.created_at ?? new Date().toISOString()),
      };
    },
  );

  const currentProfile = allProfiles.find((p) => p.id === user.id) ?? null;
  const isAdmin =
    currentProfile?.role === "admin" || currentProfile?.role === "super_admin";

  const profiles = isAdmin
    ? allProfiles
    : allProfiles.map((p) =>
        p.id === user.id
          ? p
          : {
              ...p,
              email: "",
            },
      );

  const invitations: TeamInvitation[] = isAdmin
    ? (invitationsRes.data ?? []).map((inv: Record<string, unknown>) => ({
        id: String(inv.id),
        workspaceId: String(inv.workspace_id ?? workspace.id),
        email: String(inv.email),
        fullName: String(inv.full_name),
        department: String(inv.department ?? "Operations"),
        designation: String(inv.designation ?? "Employee"),
        role: normalizeRole(inv.role),
        status: (inv.status as InvitationStatus) ?? "pending",
        invitedBy: String(inv.invited_by ?? ""),
        token: String(inv.token ?? ""),
        expiresAt: String(inv.expires_at ?? new Date().toISOString()),
        acceptedAt: (inv.accepted_at as string | null) ?? null,
        revokedAt: (inv.revoked_at as string | null) ?? null,
        createdAt: String(inv.created_at ?? new Date().toISOString()),
      }))
    : [];

  const allTasks: TaskItem[] = (tasksRes.data ?? []).map(
    (t: Record<string, unknown>) => ({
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
      completedAt: (t.completed_at as string | null) ?? null,
      completedBy: (t.completed_by as string | null) ?? null,
      approvalStatus: (t.approval_status as TaskApprovalStatus) ?? "none",
      approvedAt: (t.approved_at as string | null) ?? null,
      approvedBy: (t.approved_by as string | null) ?? null,
      approvalNote: String(t.approval_note ?? ""),
      isEmployeeCreated: Boolean(t.is_employee_created),
      position: Number(t.position ?? 0),
      createdBy: String(t.created_by ?? ""),
      updatedBy: String(t.updated_by ?? ""),
      createdAt: String(t.created_at ?? new Date().toISOString()),
      updatedAt: String(t.updated_at ?? new Date().toISOString()),
    }),
  );

  const boards: Board[] = (boardsRes.data ?? []).map(
    (b: Record<string, unknown>) => ({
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
    }),
  );

  const groups: TaskGroup[] = (groupsRes.data ?? []).map(
    (g: Record<string, unknown>) => ({
      id: String(g.id),
      boardId: String(g.board_id),
      title: String(g.title),
      color: String(g.color ?? "#0073ea"),
      position: Number(g.position ?? 0),
      isCollapsed: Boolean(g.is_collapsed),
    }),
  );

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
      entityType: String(act.entity_type ?? "task"),
      fieldName: (act.field_name as string | null) ?? null,
      oldValue: (act.old_value as string | null) ?? null,
      newValue: (act.new_value as string | null) ?? null,
      summary: String(act.summary),
      createdAt: String(act.created_at ?? new Date().toISOString()),
    }),
  );

  const checkins: DailyCheckin[] = (checkinsRes.data ?? [])
    .filter((c: Record<string, unknown>) => isAdmin || String(c.employee_id) === user.id)
    .map((c: Record<string, unknown>) => ({
      id: String(c.id),
      workspaceId: String(c.workspace_id ?? workspace.id),
      employeeId: String(c.employee_id),
      checkinDate: String(c.checkin_date),
      status: (c.status as DailyCheckinStatus) ?? "working",
      note: String(c.note ?? ""),
      createdAt: String(c.created_at ?? new Date().toISOString()),
      updatedAt: String(c.updated_at ?? new Date().toISOString()),
    }));

  const leaveRecords: LeaveRecord[] = (leaveRes.data ?? [])
    .filter((l: Record<string, unknown>) => isAdmin || String(l.employee_id) === user.id)
    .map((l: Record<string, unknown>) => ({
      id: String(l.id),
      workspaceId: String(l.workspace_id ?? workspace.id),
      employeeId: String(l.employee_id),
      leaveDate: String(l.leave_date),
      reason: String(l.reason ?? ""),
      status: l.status === "revoked" ? "revoked" : "approved",
      approvedBy: (l.approved_by as string | null) ?? null,
      createdAt: String(l.created_at ?? new Date().toISOString()),
    }));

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
      span: Number(w.span ?? 1) as 1 | 2 | 4,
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
    settings,
    departments,
    profiles,
    invitations,
    boards,
    groups,
    tasks: allTasks,
    attachments,
    comments,
    activities,
    checkins,
    leaveRecords,
    automations,
    notifications,
    widgets,
    meetings,
    knowledgeFiles,
    currentUserId: user.id,
    persistenceMode: "supabase",
  };
}
