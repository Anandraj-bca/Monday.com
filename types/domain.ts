export type UserRole = "super_admin" | "admin" | "employee";

export interface RoleChangeAudit {
  id: string;
  targetProfileId: string | null;
  targetEmail: string;
  actorProfileId: string | null;
  actorEmail: string;
  action: string;
  previousRole: string | null;
  newRole: string | null;
  previousStatus: string | null;
  newStatus: string | null;
  details: string;
  createdAt: string;
}

export type AccountStatus = "invited" | "active" | "inactive" | "suspended";

export type InvitationStatus = "pending" | "accepted" | "revoked" | "expired";

export type TaskApprovalStatus =
  | "none"
  | "pending_review"
  | "approved"
  | "changes_requested";

export type DailyCheckinStatus =
  | "working"
  | "no_work"
  | "blocked"
  | "on_leave";

export type TaskStatus =
  | "not_started"
  | "working_on_it"
  | "done"
  | "stuck"
  | "on_hold";

export type TaskPriority = "low" | "medium" | "high" | "critical";

export type BoardViewMode = "table" | "kanban";

export type NotificationKind =
  | "assigned"
  | "updated"
  | "deadline"
  | "comment"
  | "overdue";

export type BoardColumnKey =
  | "owner"
  | "status"
  | "dueDate"
  | "lastUpdated"
  | "files"
  | "priority";

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  description: string;
  createdAt: string;
}

export interface WorkspaceSettings {
  workspaceId: string;
  maxActiveAdmins: number;
  checkinDeadlineTime: string;
  workingDays: number[];
  timezone: string;
}

export interface Department {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
}

export interface EmployeeProfile {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  avatarColor: string;
  department: string;
  departmentId: string | null;
  designation: string;
  role: UserRole;
  accountStatus: AccountStatus;
  isActive: boolean;
  joinedAt: string;
  createdAt: string;
}

export interface TeamInvitation {
  id: string;
  workspaceId: string;
  email: string;
  fullName: string;
  department: string;
  designation: string;
  role: UserRole;
  status: InvitationStatus;
  invitedBy: string;
  token: string;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface Board {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  color: string;
  isFavorite: boolean;
  activeView: BoardViewMode;
  visibleColumns: BoardColumnKey[];
  createdBy: string;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskGroup {
  id: string;
  boardId: string;
  title: string;
  color: string;
  position: number;
  isCollapsed: boolean;
}

export interface TaskAttachment {
  id: string;
  taskId: string;
  fileName: string;
  filePath: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  createdAt: string;
}

export interface TaskComment {
  id: string;
  taskId: string;
  authorId: string;
  body: string;
  createdAt: string;
}

export interface TaskActivity {
  id: string;
  boardId: string;
  taskId: string | null;
  actorId: string;
  action: string;
  entityType: string;
  fieldName: string | null;
  oldValue: string | null;
  newValue: string | null;
  summary: string;
  createdAt: string;
}

export interface TaskItem {
  id: string;
  boardId: string;
  groupId: string;
  title: string;
  description: string;
  ownerId: string | null;
  assigneeIds: string[];
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  completedAt: string | null;
  completedBy: string | null;
  approvalStatus: TaskApprovalStatus;
  approvedAt: string | null;
  approvedBy: string | null;
  approvalNote: string;
  isEmployeeCreated: boolean;
  position: number;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface DailyCheckin {
  id: string;
  workspaceId: string;
  employeeId: string;
  checkinDate: string;
  status: DailyCheckinStatus;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface LeaveRecord {
  id: string;
  workspaceId: string;
  employeeId: string;
  leaveDate: string;
  reason: string;
  status: "approved" | "revoked";
  approvedBy: string | null;
  createdAt: string;
}

export interface BoardAutomation {
  id: string;
  boardId: string;
  name: string;
  triggerType: "status_changed" | "task_created" | "task_overdue";
  triggerStatus?: TaskStatus;
  actionType: "move_to_group" | "notify_owner" | "set_priority";
  targetGroupTitle?: string;
  isEnabled: boolean;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  recipientId: string;
  actorId: string;
  taskId: string | null;
  boardId: string | null;
  kind: NotificationKind;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export type DashboardWidgetType =
  | "kpi_all"
  | "kpi_in_progress"
  | "kpi_stuck"
  | "kpi_done"
  | "chart_status"
  | "chart_owner"
  | "chart_priority"
  | "chart_due_date"
  | "list_overdue"
  | "list_upcoming"
  | "list_activity"
  | "list_workload";

export interface DashboardWidget {
  id: string;
  workspaceId: string;
  boardId: string | null;
  widgetType: DashboardWidgetType;
  title: string;
  span: 1 | 2 | 4;
  position: number;
}

export interface MeetingRecording {
  id: string;
  workspaceId: string;
  boardId: string | null;
  title: string;
  recordedAt: string;
  durationMinutes: number;
  participants: string[];
  summary: string;
  actionItems: string[];
  recordingUrl: string | null;
}

export interface KnowledgeFile {
  id: string;
  workspaceId: string;
  title: string;
  category: string;
  content: string;
  fileName: string | null;
  filePath: string | null;
  authorId: string;
  updatedAt: string;
}

export interface WorkspaceState {
  workspace: Workspace;
  settings: WorkspaceSettings;
  departments: Department[];
  profiles: EmployeeProfile[];
  invitations: TeamInvitation[];
  boards: Board[];
  groups: TaskGroup[];
  tasks: TaskItem[];
  attachments: TaskAttachment[];
  comments: TaskComment[];
  activities: TaskActivity[];
  checkins: DailyCheckin[];
  leaveRecords: LeaveRecord[];
  automations: BoardAutomation[];
  notifications: AppNotification[];
  widgets: DashboardWidget[];
  meetings: MeetingRecording[];
  knowledgeFiles: KnowledgeFile[];
  currentUserId: string;
  persistenceMode: "supabase";
}

export type SortField =
  | "position"
  | "title"
  | "dueDate"
  | "priority"
  | "status"
  | "updatedAt";

export interface TaskFilterState {
  search: string;
  personId: string | "all" | "unassigned";
  status: TaskStatus | "all";
  priority: TaskPriority | "all";
  groupId: string | "all";
  dueFilter: "all" | "overdue" | "today" | "upcoming" | "none";
  sortBy: SortField;
  sortDir: "asc" | "desc";
  groupBy: "group" | "status" | "priority" | "owner";
}

export type AiActionType =
  | "task_summary"
  | "daily_work"
  | "overdue_analysis"
  | "workload_insights"
  | "task_creation"
  | "progress_summary"
  | "search_assistance"
  | "freeform";
