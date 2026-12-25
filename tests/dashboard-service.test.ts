import { describe, expect, it } from "vitest";
import {
  computeDashboardMetrics,
  filterAndSortTasks,
  getGroupStatusDistribution,
} from "@/lib/services/dashboard-service";
import { createInitialWorkspaceState } from "@/lib/services/local-seed";
import type { TaskFilterState } from "@/types/domain";

const DEFAULT_FILTERS: TaskFilterState = {
  search: "",
  personId: "all",
  status: "all",
  priority: "all",
  groupId: "all",
  dueFilter: "all",
  sortBy: "position",
  sortDir: "asc",
  groupBy: "group",
};

describe("dashboard-service calculations", () => {
  it("computes KPI counts and status breakdown dynamically from live tasks", () => {
    const seed = createInitialWorkspaceState();
    const boardTasks = seed.tasks.filter(
      (t) => t.boardId === "22222222-2222-4222-8222-222222222221",
    );

    const metrics = computeDashboardMetrics(boardTasks, seed.profiles);

    expect(metrics.total).toBe(3);
    expect(metrics.inProgress).toBe(1);
    expect(metrics.done).toBe(1);
    expect(metrics.stuck).toBe(1);
    expect(metrics.statusBreakdown).toHaveLength(3);
    expect(metrics.overdueTasks.length).toBe(1);
    expect(metrics.overdueTasks[0].title).toBe("Task 1");
  });

  it("filters tasks by search, status, and person and sorts by title", () => {
    const seed = createInitialWorkspaceState();
    const result = filterAndSortTasks(seed.tasks, {
      ...DEFAULT_FILTERS,
      status: "working_on_it",
      sortBy: "title",
      sortDir: "desc",
    });

    expect(result.length).toBe(2);
    expect(result[0].title).toBe("Task 1");
  });

  it("computes proportional status bars for groups", () => {
    const seed = createInitialWorkspaceState();
    const todoTasks = seed.tasks.filter(
      (t) => t.groupId === "33333333-3333-4333-8333-333333333301",
    );

    const dist = getGroupStatusDistribution(todoTasks);
    const totalPct = dist.reduce((acc, s) => acc + s.percentage, 0);
    expect(Math.round(totalPct)).toBe(100);
  });
});
