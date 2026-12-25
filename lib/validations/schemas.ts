import { z } from "zod";

const STRICT_EMAIL_REGEX =
  /^[a-zA-Z0-9](?:[a-zA-Z0-9._%+-]{0,62}[a-zA-Z0-9])?@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.[a-zA-Z]{2,}$/;

export const strictEmailSchema = z
  .string()
  .trim()
  .min(5, "Valid work email is required")
  .max(254, "Email address is too long")
  .refine((val) => !val.includes("..") && STRICT_EMAIL_REGEX.test(val), {
    message: "Please enter a valid work email address (e.g. name@vimimagic.com)",
  })
  .transform((val) => val.toLowerCase());

export const userRoleSchema = z.enum(["super_admin", "admin", "employee"]);
export const invitableRoleSchema = z.enum(["admin", "employee"]);
export const accountStatusSchema = z.enum([
  "invited",
  "active",
  "inactive",
  "suspended",
]);
export const dailyCheckinStatusSchema = z.enum([
  "working",
  "no_work",
  "blocked",
  "on_leave",
]);
export const taskApprovalStatusSchema = z.enum([
  "none",
  "pending_review",
  "approved",
  "changes_requested",
]);
export const taskStatusSchema = z.enum([
  "not_started",
  "working_on_it",
  "done",
  "stuck",
  "on_hold",
]);
export const taskPrioritySchema = z.enum(["low", "medium", "high", "critical"]);
export const boardViewSchema = z.enum(["table", "kanban"]);
export const columnKeySchema = z.enum([
  "owner",
  "status",
  "dueDate",
  "lastUpdated",
  "files",
  "priority",
]);

export const loginSchema = z.object({
  email: strictEmailSchema,
  password: z.string().min(6, "Password must be at least 6 characters").max(128),
});

export const acceptInviteSchema = z.object({
  email: strictEmailSchema,
  token: z.string().trim().min(10, "Valid invitation token is required"),
  fullName: z.string().trim().min(2, "Full name is required").max(80).optional(),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});

export const resetPasswordRequestSchema = z.object({
  email: strictEmailSchema,
});

export const createBoardSchema = z.object({
  name: z.string().trim().min(1, "Board name is required").max(80),
  description: z.string().trim().max(400).optional().default(""),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default("#0073ea"),
});

export const updateBoardSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(400).optional(),
  isFavorite: z.boolean().optional(),
  activeView: boardViewSchema.optional(),
  visibleColumns: z.array(columnKeySchema).optional(),
});

export const createGroupSchema = z.object({
  boardId: z.string().min(1),
  title: z.string().trim().min(1, "Group title is required").max(60),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default("#0073ea"),
});

export const updateGroupSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1).max(60).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  isCollapsed: z.boolean().optional(),
  position: z.number().int().min(0).optional(),
});

export const createTaskSchema = z.object({
  boardId: z.string().min(1),
  groupId: z.string().min(1),
  title: z.string().trim().min(1, "Task title is required").max(180),
  description: z.string().trim().max(4000).optional().default(""),
  ownerId: z.string().nullable().optional().default(null),
  assigneeIds: z.array(z.string()).optional().default([]),
  status: taskStatusSchema.optional().default("not_started"),
  priority: taskPrioritySchema.optional().default("medium"),
  dueDate: z.string().nullable().optional().default(null),
});

export const employeeSelfTaskSchema = z.object({
  title: z.string().trim().min(1, "Task title is required").max(180),
  description: z.string().trim().max(4000).optional().default(""),
  priority: taskPrioritySchema.optional().default("medium"),
  dueDate: z.string().nullable().optional().default(null),
  boardId: z.string().min(1).optional(),
});

export const updateTaskSchema = z.object({
  id: z.string().min(1),
  groupId: z.string().min(1).optional(),
  title: z.string().trim().min(1).max(180).optional(),
  description: z.string().max(4000).optional(),
  ownerId: z.string().nullable().optional(),
  assigneeIds: z.array(z.string()).optional(),
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
  dueDate: z.string().nullable().optional(),
  position: z.number().int().min(0).optional(),
});

export const taskApprovalActionSchema = z.object({
  taskId: z.string().min(1),
  action: z.enum(["confirm", "reopen", "request_changes"]),
  note: z.string().trim().max(1000).optional().default(""),
});

export const dailyCheckinSchema = z.object({
  status: dailyCheckinStatusSchema,
  note: z.string().trim().max(500).optional().default(""),
  checkinDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const leaveRecordSchema = z.object({
  employeeId: z.string().min(1),
  leaveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().trim().max(300).optional().default(""),
  status: z.enum(["approved", "revoked"]).default("approved"),
});

export const createCommentSchema = z.object({
  taskId: z.string().min(1),
  body: z.string().trim().min(1, "Comment cannot be empty").max(2000),
});

export const inviteMemberSchema = z.object({
  fullName: z.string().trim().min(2, "Name is required").max(80),
  email: strictEmailSchema,
  department: z.string().trim().min(1).max(60),
  designation: z.string().trim().min(1).max(60),
  role: invitableRoleSchema.default("employee"),
});

export const updateMemberSchema = z.object({
  id: z.string().min(1),
  fullName: z.string().trim().min(2, "Name must be at least 2 characters").max(80).optional(),
  email: strictEmailSchema.optional(),
  role: invitableRoleSchema.optional(),
  department: z.string().trim().min(1).max(60).optional(),
  designation: z.string().trim().min(1).max(60).optional(),
  accountStatus: accountStatusSchema.optional(),
  isActive: z.boolean().optional(),
});

export const updateWorkspaceSettingsSchema = z.object({
  maxActiveAdmins: z.number().int().min(1).max(50),
  checkinDeadlineTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
});

export const transferOwnershipSchema = z.object({
  targetUserId: z.string().min(1, "Target user is required"),
  confirmationText: z.literal("TRANSFER OWNERSHIP"),
});

export const updateSelfProfileSchema = z.object({
  fullName: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  designation: z.string().trim().min(1).max(60),
});

export const aiRequestSchema = z.object({
  action: z.enum([
    "task_summary",
    "daily_work",
    "overdue_analysis",
    "workload_insights",
    "task_creation",
    "progress_summary",
    "search_assistance",
    "freeform",
  ]),
  prompt: z.string().trim().min(1).max(1500),
  boardId: z.string().optional(),
  taskId: z.string().optional(),
});
