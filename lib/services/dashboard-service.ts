import { PRIORITY_MAP, STATUS_MAP, TASK_PRIORITIES, TASK_STATUSES } from "@/config/statuses";
import { isTaskDueToday, isTaskOverdue, isTaskUpcoming } from "@/lib/utils/dates";
import type {
  EmployeeProfile,
  TaskFilterState,
  TaskItem,
  TaskPriority,
  TaskStatus,
} from "@/types/domain";

export interface BreakdownSlice {
  key: string;
  label: string;
  count: number;
  percentage: number;
  color: string;
}

export interface OwnerWorkloadItem {
  ownerId: string;
  ownerName: string;
  avatarColor: string;
  total: number;
  workingOnIt: number;
  done: number;
  stuck: number;
  overdue: number;
}

export interface DueDateBucket {
  key: "overdue" | "today" | "upcoming" | "later" | "none";
  label: string;
  count: number;
  color: string;
}

export interface DashboardMetrics {
  total: number;
  inProgress: number;
  stuck: number;
  done: number;
  notStarted: number;
  onHold: number;
  statusBreakdown: BreakdownSlice[];
  ownerBreakdown: OwnerWorkloadItem[];
  priorityBreakdown: BreakdownSlice[];
  dueDateBreakdown: DueDateBucket[];
  overdueTasks: TaskItem[];
  upcomingDeadlines: TaskItem[];
}

export function filterAndSortTasks(
  tasks: TaskItem[],
  filters: TaskFilterState,
  referenceDate: Date = new Date(),
): TaskItem[] {
  const query = filters.search.trim().toLowerCase();

  const filtered = tasks.filter((task) => {
    if (query && !task.title.toLowerCase().includes(query) && !task.description.toLowerCase().includes(query)) {
      return false;
    }
    if (filters.personId === "unassigned") {
      if (task.ownerId !== null && task.assigneeIds.length > 0) return false;
    } else if (filters.personId !== "all") {
      const assigned =
        task.ownerId === filters.personId || task.assigneeIds.includes(filters.personId);
      if (!assigned) return false;
    }
    if (filters.status !== "all" && task.status !== filters.status) {
      return false;
    }
    if (filters.priority !== "all" && task.priority !== filters.priority) {
      return false;
    }
    if (filters.groupId !== "all" && task.groupId !== filters.groupId) {
      return false;
    }
    if (filters.dueFilter === "overdue" && !isTaskOverdue(task.dueDate, task.status, referenceDate)) {
      return false;
    }
    if (filters.dueFilter === "today" && !isTaskDueToday(task.dueDate, referenceDate)) {
      return false;
    }
    if (filters.dueFilter === "upcoming" && !isTaskUpcoming(task.dueDate, task.status, 7, referenceDate)) {
      return false;
    }
    if (filters.dueFilter === "none" && task.dueDate !== null) {
      return false;
    }
    return true;
  });

  const priorityRank: Record<TaskPriority, number> = {
    critical: 4,
    high: 3,
    medium: 2,
    low: 1,
  };

  const statusRank: Record<TaskStatus, number> = {
    stuck: 5,
    working_on_it: 4,
    not_started: 3,
    on_hold: 2,
    done: 1,
  };

  const dir = filters.sortDir === "asc" ? 1 : -1;

  return [...filtered].sort((a, b) => {
    switch (filters.sortBy) {
      case "title":
        return a.title.localeCompare(b.title) * dir;
      case "dueDate": {
        const at = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        const bt = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        return (at - bt) * dir;
      }
      case "priority":
        return (priorityRank[a.priority] - priorityRank[b.priority]) * dir;
      case "status":
        return (statusRank[a.status] - statusRank[b.status]) * dir;
      case "updatedAt":
        return (new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()) * dir;
      case "position":
      default:
        return (a.position - b.position) * dir;
    }
  });
}

export function computeDashboardMetrics(
  tasks: TaskItem[],
  profiles: EmployeeProfile[],
  referenceDate: Date = new Date(),
): DashboardMetrics {
  const total = tasks.length;
  const inProgress = tasks.filter((t) => t.status === "working_on_it").length;
  const stuck = tasks.filter((t) => t.status === "stuck").length;
  const done = tasks.filter((t) => t.status === "done").length;
  const notStarted = tasks.filter((t) => t.status === "not_started").length;
  const onHold = tasks.filter((t) => t.status === "on_hold").length;

  const statusBreakdown: BreakdownSlice[] = TASK_STATUSES.map((meta) => {
    const count = tasks.filter((t) => t.status === meta.value).length;
    return {
      key: meta.value,
      label: meta.label,
      count,
      percentage: total > 0 ? Number(((count / total) * 100).toFixed(1)) : 0,
      color: meta.bg,
    };
  }).filter((slice) => slice.count > 0);

  const priorityBreakdown: BreakdownSlice[] = TASK_PRIORITIES.map((meta) => {
    const count = tasks.filter((t) => t.priority === meta.value).length;
    return {
      key: meta.value,
      label: meta.label,
      count,
      percentage: total > 0 ? Number(((count / total) * 100).toFixed(1)) : 0,
      color: meta.bg,
    };
  });

  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  const ownerMap = new Map<string, OwnerWorkloadItem>();

  for (const task of tasks) {
    const ownerKey = task.ownerId ?? "unassigned";
    const profile = task.ownerId ? profileMap.get(task.ownerId) : undefined;
    const existing = ownerMap.get(ownerKey) ?? {
      ownerId: ownerKey,
      ownerName: profile ? profile.fullName : "Unassigned",
      avatarColor: profile ? profile.avatarColor : "#9699a6",
      total: 0,
      workingOnIt: 0,
      done: 0,
      stuck: 0,
      overdue: 0,
    };
    existing.total += 1;
    if (task.status === "working_on_it") existing.workingOnIt += 1;
    if (task.status === "done") existing.done += 1;
    if (task.status === "stuck") existing.stuck += 1;
    if (isTaskOverdue(task.dueDate, task.status, referenceDate)) existing.overdue += 1;
    ownerMap.set(ownerKey, existing);
  }

  const ownerBreakdown = Array.from(ownerMap.values()).sort((a, b) => b.total - a.total);

  let overdueCount = 0;
  let todayCount = 0;
  let upcomingCount = 0;
  let laterCount = 0;
  let noneCount = 0;

  for (const task of tasks) {
    if (!task.dueDate) {
      noneCount += 1;
    } else if (isTaskOverdue(task.dueDate, task.status, referenceDate)) {
      overdueCount += 1;
    } else if (isTaskDueToday(task.dueDate, referenceDate)) {
      todayCount += 1;
    } else if (isTaskUpcoming(task.dueDate, task.status, 7, referenceDate)) {
      upcomingCount += 1;
    } else {
      laterCount += 1;
    }
  }

  const dueDateBreakdown: DueDateBucket[] = [
    { key: "overdue", label: "Overdue", count: overdueCount, color: "#df2f4a" },
    { key: "today", label: "Due Today", count: todayCount, color: "#fdab3d" },
    { key: "upcoming", label: "Next 7 Days", count: upcomingCount, color: "#0073ea" },
    { key: "later", label: "Later / Done", count: laterCount, color: "#00c875" },
    { key: "none", label: "No Date", count: noneCount, color: "#c4c4c4" },
  ];

  const overdueTasks = tasks
    .filter((t) => isTaskOverdue(t.dueDate, t.status, referenceDate))
    .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""));

  const upcomingDeadlines = tasks
    .filter(
      (t) =>
        t.status !== "done" &&
        t.dueDate !== null &&
        !isTaskOverdue(t.dueDate, t.status, referenceDate),
    )
    .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""));

  return {
    total,
    inProgress,
    stuck,
    done,
    notStarted,
    onHold,
    statusBreakdown,
    ownerBreakdown,
    priorityBreakdown,
    dueDateBreakdown,
    overdueTasks,
    upcomingDeadlines,
  };
}

export function getGroupStatusDistribution(tasks: TaskItem[]): BreakdownSlice[] {
  const total = tasks.length;
  if (total === 0) return [];
  const counts = new Map<TaskStatus, number>();
  for (const task of tasks) {
    counts.set(task.status, (counts.get(task.status) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([status, count]) => ({
      key: status,
      label: STATUS_MAP[status].label,
      count,
      percentage: (count / total) * 100,
      color: STATUS_MAP[status].bg,
    }))
    .sort((a, b) => {
      const order: Record<string, number> = {
        done: 0,
        working_on_it: 1,
        stuck: 2,
        on_hold: 3,
        not_started: 4,
      };
      return (order[a.key] ?? 9) - (order[b.key] ?? 9);
    });
}

export function getPriorityMeta(priority: TaskPriority) {
  return PRIORITY_MAP[priority];
}
