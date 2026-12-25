import { z } from "zod";

export const userRoleSchema = z.enum(["admin", "manager", "member"]);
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

export const createCommentSchema = z.object({
  taskId: z.string().min(1),
  body: z.string().trim().min(1, "Comment cannot be empty").max(2000),
});

export const inviteMemberSchema = z.object({
  fullName: z.string().trim().min(2, "Name is required").max(80),
  email: z.string().trim().email("Valid work email is required"),
  department: z.string().trim().min(1).max(60),
  designation: z.string().trim().min(1).max(60),
  role: userRoleSchema.default("member"),
});

export const updateMemberSchema = z.object({
  id: z.string().min(1),
  role: userRoleSchema.optional(),
  department: z.string().trim().min(1).max(60).optional(),
  designation: z.string().trim().min(1).max(60).optional(),
  isActive: z.boolean().optional(),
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
