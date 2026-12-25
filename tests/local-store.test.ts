import { describe, expect, it } from "vitest";
import { createInitialWorkspaceState } from "@/lib/services/local-seed";
import { formatDateRangePill, isTaskOverdue } from "@/lib/utils/dates";

describe("date utilities and seed workspace", () => {
  it("formats Monday-style date range pills cleanly", () => {
    expect(formatDateRangePill(["2026-12-24", "2026-12-25", "2026-12-26"])).toBe(
      "Dec 24 - 26",
    );
    expect(formatDateRangePill([])).toBe("-");
  });

  it("marks past dates as overdue only when task is not Done", () => {
    const ref = new Date(2026, 11, 25);
    expect(isTaskOverdue("2026-12-24", "working_on_it", ref)).toBe(true);
    expect(isTaskOverdue("2026-12-24", "done", ref)).toBe(false);
  });

  it("initializes Vimi Magic Main workspace with default boards and groups", () => {
    const state = createInitialWorkspaceState();
    expect(state.workspace.name).toBe("Main workspace");
    expect(state.boards.length).toBeGreaterThanOrEqual(2);
    expect(state.groups.some((g) => g.title === "To-Do")).toBe(true);
    expect(state.groups.some((g) => g.title === "In Progress")).toBe(true);
    expect(state.groups.some((g) => g.title === "Completed")).toBe(true);
  });
});
