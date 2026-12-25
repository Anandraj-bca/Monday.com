import type { TaskPriority, TaskStatus } from "@/types/domain";

export interface StatusMeta {
  value: TaskStatus;
  label: string;
  bg: string;
  hoverBg: string;
  text: string;
  dot: string;
}

export const TASK_STATUSES: StatusMeta[] = [
  {
    value: "working_on_it",
    label: "Working on it",
    bg: "#fdab3d",
    hoverBg: "#ec9b2f",
    text: "#ffffff",
    dot: "#fdab3d",
  },
  {
    value: "done",
    label: "Done",
    bg: "#00c875",
    hoverBg: "#00b368",
    text: "#ffffff",
    dot: "#00c875",
  },
  {
    value: "stuck",
    label: "Stuck",
    bg: "#df2f4a",
    hoverBg: "#c9253e",
    text: "#ffffff",
    dot: "#df2f4a",
  },
  {
    value: "not_started",
    label: "Not Started",
    bg: "#c4c4c4",
    hoverBg: "#b0b0b0",
    text: "#ffffff",
    dot: "#c4c4c4",
  },
  {
    value: "on_hold",
    label: "On Hold",
    bg: "#9d50dd",
    hoverBg: "#893ec9",
    text: "#ffffff",
    dot: "#9d50dd",
  },
];

export const STATUS_MAP: Record<TaskStatus, StatusMeta> = Object.fromEntries(
  TASK_STATUSES.map((item) => [item.value, item]),
) as Record<TaskStatus, StatusMeta>;

export interface PriorityMeta {
  value: TaskPriority;
  label: string;
  bg: string;
  text: string;
}

export const TASK_PRIORITIES: PriorityMeta[] = [
  { value: "critical", label: "Critical", bg: "#333333", text: "#ffffff" },
  { value: "high", label: "High", bg: "#401694", text: "#ffffff" },
  { value: "medium", label: "Medium", bg: "#5559df", text: "#ffffff" },
  { value: "low", label: "Low", bg: "#579bfc", text: "#ffffff" },
];

export const PRIORITY_MAP: Record<TaskPriority, PriorityMeta> =
  Object.fromEntries(
    TASK_PRIORITIES.map((item) => [item.value, item]),
  ) as Record<TaskPriority, PriorityMeta>;

export const GROUP_COLORS = [
  "#0073ea",
  "#fdab3d",
  "#00c875",
  "#9d50dd",
  "#df2f4a",
  "#037f4c",
  "#579bfc",
];
