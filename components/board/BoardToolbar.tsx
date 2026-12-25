"use client";

import React, { useState } from "react";
import {
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  EyeOff,
  Filter,
  Layers,
  MoreHorizontal,
  Plus,
  Search,
  User,
  X,
} from "lucide-react";
import { TASK_PRIORITIES, TASK_STATUSES } from "@/config/statuses";
import type {
  BoardColumnKey,
  EmployeeProfile,
  SortField,
  TaskFilterState,
  TaskGroup,
  TaskPriority,
  TaskStatus,
} from "@/types/domain";

const COLUMN_OPTIONS: Array<{ key: BoardColumnKey; label: string }> = [
  { key: "owner", label: "Owner" },
  { key: "status", label: "Status" },
  { key: "dueDate", label: "Due date" },
  { key: "lastUpdated", label: "Last updated" },
  { key: "files", label: "Files" },
  { key: "priority", label: "Priority" },
];

export function BoardToolbar({
  filters,
  onChangeFilters,
  groups,
  profiles,
  visibleColumns,
  onChangeVisibleColumns,
  allCollapsed,
  onToggleCollapseAll,
  onNewTask,
  onNewGroup,
  onExportCsv,
}: {
  filters: TaskFilterState;
  onChangeFilters: (next: TaskFilterState) => void;
  groups: TaskGroup[];
  profiles: EmployeeProfile[];
  visibleColumns: BoardColumnKey[];
  onChangeVisibleColumns: (cols: BoardColumnKey[]) => void;
  allCollapsed: boolean;
  onToggleCollapseAll: () => void;
  onNewTask: () => void;
  onNewGroup: () => void;
  onExportCsv: () => void;
}) {
  const [openMenu, setOpenMenu] = useState<
    "new" | "person" | "filter" | "sort" | "hide" | "groupBy" | "more" | null
  >(null);
  const [searchExpanded, setSearchExpanded] = useState(
    Boolean(filters.search),
  );

  const activeFilterCount =
    (filters.personId !== "all" ? 1 : 0) +
    (filters.status !== "all" ? 1 : 0) +
    (filters.priority !== "all" ? 1 : 0) +
    (filters.groupId !== "all" ? 1 : 0) +
    (filters.dueFilter !== "all" ? 1 : 0);

  const toggleColumn = (key: BoardColumnKey) => {
    if (visibleColumns.includes(key)) {
      if (visibleColumns.length === 1) return;
      onChangeVisibleColumns(visibleColumns.filter((c) => c !== key));
    } else {
      onChangeVisibleColumns([...visibleColumns, key]);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 bg-white">
      <div className="flex flex-wrap items-center gap-1.5">
        {/* Split New Task Button matching Monday.com blue primary */}
        <div className="relative inline-flex items-center rounded-[4px] bg-[#0073ea] text-white shadow-xs">
          <button
            type="button"
            onClick={onNewTask}
            className="px-3 py-1.5 text-[13px] font-medium hover:bg-[#0060b9] rounded-l-[4px] cursor-pointer"
          >
            New task
          </button>
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === "new" ? null : "new")}
            className="border-l border-white/25 px-1.5 py-1.5 hover:bg-[#0060b9] rounded-r-[4px] cursor-pointer"
            aria-label="More creation options"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
          {openMenu === "new" && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setOpenMenu(null)}
              />
              <div className="absolute left-0 top-9 z-40 w-44 rounded-lg border border-[#d0d4e4] bg-white py-1 text-[#323338] shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    onNewTask();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs hover:bg-[#f5f6f8] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 text-[#0073ea]" />
                  New task
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNewGroup();
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs hover:bg-[#f5f6f8] cursor-pointer"
                >
                  <Layers className="h-3.5 w-3.5 text-[#0073ea]" />
                  New group of tasks
                </button>
              </div>
            </>
          )}
        </div>

        {/* Inline Board Search */}
        {searchExpanded ? (
          <div className="flex items-center gap-1 rounded-[4px] border border-[#0073ea] bg-white px-2 h-8">
            <Search className="h-3.5 w-3.5 text-[#0073ea]" />
            <input
              autoFocus
              value={filters.search}
              onChange={(e) =>
                onChangeFilters({ ...filters, search: e.target.value })
              }
              placeholder="Search tasks..."
              className="w-36 text-xs text-[#323338] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                onChangeFilters({ ...filters, search: "" });
                setSearchExpanded(false);
              }}
              className="text-[#676879] hover:text-[#323338] cursor-pointer"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setSearchExpanded(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-[4px] px-2.5 text-[13px] text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
          >
            <Search className="h-3.5 w-3.5 text-[#676879]" />
            <span>Search</span>
          </button>
        )}

        {/* Person Filter */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === "person" ? null : "person")}
            className={`inline-flex h-8 items-center gap-1.5 rounded-[4px] px-2.5 text-[13px] cursor-pointer ${
              filters.personId !== "all"
                ? "bg-[#cce5ff]/80 font-medium text-[#0060b9]"
                : "text-[#323338] hover:bg-[#f5f6f8]"
            }`}
          >
            <User className="h-3.5 w-3.5" />
            <span>Person</span>
          </button>
          {openMenu === "person" && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setOpenMenu(null)}
              />
              <div className="absolute left-0 top-9 z-40 w-52 rounded-lg border border-[#d0d4e4] bg-white py-1.5 shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    onChangeFilters({ ...filters, personId: "all" });
                    setOpenMenu(null);
                  }}
                  className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-[#f5f6f8] cursor-pointer ${
                    filters.personId === "all" ? "font-semibold text-[#0073ea]" : ""
                  }`}
                >
                  All team members
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeFilters({ ...filters, personId: "unassigned" });
                    setOpenMenu(null);
                  }}
                  className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-[#f5f6f8] cursor-pointer ${
                    filters.personId === "unassigned"
                      ? "font-semibold text-[#0073ea]"
                      : ""
                  }`}
                >
                  Unassigned
                </button>
                <div className="my-1 border-t border-[#e6e9ef]" />
                {profiles.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onChangeFilters({ ...filters, personId: p.id });
                      setOpenMenu(null);
                    }}
                    className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-[#f5f6f8] cursor-pointer ${
                      filters.personId === p.id
                        ? "font-semibold text-[#0073ea]"
                        : ""
                    }`}
                  >
                    {p.fullName}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Multi Filter */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === "filter" ? null : "filter")}
            className={`inline-flex h-8 items-center gap-1.5 rounded-[4px] px-2.5 text-[13px] cursor-pointer ${
              activeFilterCount > 0
                ? "bg-[#cce5ff]/80 font-medium text-[#0060b9]"
                : "text-[#323338] hover:bg-[#f5f6f8]"
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-[#0073ea] px-1.5 text-[10px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>

          {openMenu === "filter" && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setOpenMenu(null)}
              />
              <div className="absolute left-0 top-9 z-40 w-72 rounded-lg border border-[#d0d4e4] bg-white p-3.5 shadow-xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#323338]">
                    Filter Tasks
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeFilters({
                        ...filters,
                        personId: "all",
                        status: "all",
                        priority: "all",
                        groupId: "all",
                        dueFilter: "all",
                      })
                    }
                    className="text-[11px] font-medium text-[#0073ea] hover:underline cursor-pointer"
                  >
                    Clear all
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] text-[#676879] mb-1">
                    Status
                  </label>
                  <select
                    value={filters.status}
                    onChange={(e) =>
                      onChangeFilters({
                        ...filters,
                        status: e.target.value as TaskStatus | "all",
                      })
                    }
                    className="h-7 w-full rounded border border-[#c3c6d4] px-2 text-xs"
                  >
                    <option value="all">All statuses</option>
                    {TASK_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-[#676879] mb-1">
                    Priority
                  </label>
                  <select
                    value={filters.priority}
                    onChange={(e) =>
                      onChangeFilters({
                        ...filters,
                        priority: e.target.value as TaskPriority | "all",
                      })
                    }
                    className="h-7 w-full rounded border border-[#c3c6d4] px-2 text-xs"
                  >
                    <option value="all">All priorities</option>
                    {TASK_PRIORITIES.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-[#676879] mb-1">
                    Due Date
                  </label>
                  <select
                    value={filters.dueFilter}
                    onChange={(e) =>
                      onChangeFilters({
                        ...filters,
                        dueFilter: e.target.value as TaskFilterState["dueFilter"],
                      })
                    }
                    className="h-7 w-full rounded border border-[#c3c6d4] px-2 text-xs"
                  >
                    <option value="all">Any date</option>
                    <option value="overdue">Overdue</option>
                    <option value="today">Due today</option>
                    <option value="upcoming">Next 7 days</option>
                    <option value="none">No due date</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-[#676879] mb-1">
                    Group
                  </label>
                  <select
                    value={filters.groupId}
                    onChange={(e) =>
                      onChangeFilters({ ...filters, groupId: e.target.value })
                    }
                    className="h-7 w-full rounded border border-[#c3c6d4] px-2 text-xs"
                  >
                    <option value="all">All groups</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Sort */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === "sort" ? null : "sort")}
            className={`inline-flex h-8 items-center gap-1.5 rounded-[4px] px-2.5 text-[13px] cursor-pointer ${
              filters.sortBy !== "position"
                ? "bg-[#cce5ff]/80 font-medium text-[#0060b9]"
                : "text-[#323338] hover:bg-[#f5f6f8]"
            }`}
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            <span>Sort</span>
          </button>
          {openMenu === "sort" && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setOpenMenu(null)}
              />
              <div className="absolute left-0 top-9 z-40 w-48 rounded-lg border border-[#d0d4e4] bg-white py-1.5 shadow-xl">
                {(
                  [
                    { field: "position", label: "Manual order" },
                    { field: "title", label: "Task name" },
                    { field: "dueDate", label: "Due date" },
                    { field: "priority", label: "Priority" },
                    { field: "status", label: "Status" },
                    { field: "updatedAt", label: "Last updated" },
                  ] as Array<{ field: SortField; label: string }>
                ).map((item) => (
                  <button
                    key={item.field}
                    type="button"
                    onClick={() => {
                      const nextDir =
                        filters.sortBy === item.field && filters.sortDir === "asc"
                          ? "desc"
                          : "asc";
                      onChangeFilters({
                        ...filters,
                        sortBy: item.field,
                        sortDir: nextDir,
                      });
                      setOpenMenu(null);
                    }}
                    className={`flex w-full items-center justify-between px-3 py-1.5 text-xs hover:bg-[#f5f6f8] cursor-pointer ${
                      filters.sortBy === item.field
                        ? "font-semibold text-[#0073ea]"
                        : ""
                    }`}
                  >
                    <span>{item.label}</span>
                    {filters.sortBy === item.field && (
                      <span className="text-[10px] uppercase">
                        {filters.sortDir}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Hide Columns */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === "hide" ? null : "hide")}
            className="inline-flex h-8 items-center gap-1.5 rounded-[4px] px-2.5 text-[13px] text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
          >
            <EyeOff className="h-3.5 w-3.5 text-[#676879]" />
            <span>Hide</span>
          </button>
          {openMenu === "hide" && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setOpenMenu(null)}
              />
              <div className="absolute left-0 top-9 z-40 w-48 rounded-lg border border-[#d0d4e4] bg-white p-2 shadow-xl space-y-1">
                <div className="px-2 py-1 text-[11px] font-semibold text-[#676879]">
                  Visible Columns
                </div>
                {COLUMN_OPTIONS.map((col) => {
                  const checked = visibleColumns.includes(col.key);
                  return (
                    <label
                      key={col.key}
                      className="flex items-center gap-2 rounded px-2 py-1 text-xs text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleColumn(col.key)}
                        className="accent-[#0073ea]"
                      />
                      <span>{col.label}</span>
                    </label>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Group By */}
        <div className="relative">
          <button
            type="button"
            onClick={() =>
              setOpenMenu(openMenu === "groupBy" ? null : "groupBy")
            }
            className={`inline-flex h-8 items-center gap-1.5 rounded-[4px] px-2.5 text-[13px] cursor-pointer ${
              filters.groupBy !== "group"
                ? "bg-[#cce5ff]/80 font-medium text-[#0060b9]"
                : "text-[#323338] hover:bg-[#f5f6f8]"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Group by</span>
          </button>
          {openMenu === "groupBy" && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setOpenMenu(null)}
              />
              <div className="absolute left-0 top-9 z-40 w-44 rounded-lg border border-[#d0d4e4] bg-white py-1 shadow-xl">
                {(
                  [
                    { key: "group", label: "Task Groups (default)" },
                    { key: "status", label: "Status" },
                    { key: "priority", label: "Priority" },
                    { key: "owner", label: "Owner" },
                  ] as Array<{ key: TaskFilterState["groupBy"]; label: string }>
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      onChangeFilters({ ...filters, groupBy: item.key });
                      setOpenMenu(null);
                    }}
                    className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-[#f5f6f8] cursor-pointer ${
                      filters.groupBy === item.key
                        ? "font-semibold text-[#0073ea]"
                        : ""
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* More Options */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === "more" ? null : "more")}
            className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-[#676879] hover:bg-[#f5f6f8] cursor-pointer"
            aria-label="More toolbar options"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
          {openMenu === "more" && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setOpenMenu(null)}
              />
              <div className="absolute left-0 top-9 z-40 w-48 rounded-lg border border-[#d0d4e4] bg-white py-1 shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    onExportCsv();
                    setOpenMenu(null);
                  }}
                  className="block w-full px-3 py-1.5 text-left text-xs text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
                >
                  Export tasks to CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onToggleCollapseAll();
                    setOpenMenu(null);
                  }}
                  className="block w-full px-3 py-1.5 text-left text-xs text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
                >
                  {allCollapsed ? "Expand all groups" : "Collapse all groups"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Right Collapse-All Chevron */}
      <button
        type="button"
        onClick={onToggleCollapseAll}
        className="hidden sm:flex h-7 w-7 items-center justify-center rounded-full border border-[#d0d4e4] text-[#676879] hover:bg-[#f5f6f8] cursor-pointer"
        title={allCollapsed ? "Expand all groups" : "Collapse all groups"}
        aria-label="Toggle collapse all groups"
      >
        {allCollapsed ? (
          <ChevronDown className="h-3.5 w-3.5" />
        ) : (
          <ChevronUp className="h-3.5 w-3.5" />
        )}
      </button>
    </div>
  );
}
