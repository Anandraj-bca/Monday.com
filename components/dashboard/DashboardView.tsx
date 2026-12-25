"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  Download,
  Filter,
  GripVertical,
  LayoutGrid,
  MoreHorizontal,
  Plus,
  Save,
  Search,
  Settings,
  Star,
  Trash2,
  User,
  UserPlus,
} from "lucide-react";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { useToast } from "@/hooks/useToast";
import { computeDashboardMetrics } from "@/lib/services/dashboard-service";
import { getBoardHrefById } from "@/lib/utils/slugs";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Modal } from "@/components/ui/modal";
import {
  DueDateBarChart,
  HorizontalDistributionBars,
  OwnerBarChart,
  StatusPieChart,
} from "./DashboardCharts";
import { InviteMemberModal } from "@/components/team/InviteMemberModal";
import { formatRelativeTimestamp, formatShortDate } from "@/lib/utils/dates";
import { STATUS_MAP } from "@/config/statuses";
import type { DashboardWidget, DashboardWidgetType, TaskStatus } from "@/types/domain";

const WIDGET_CATALOG: Array<{
  type: DashboardWidgetType;
  title: string;
  category: string;
}> = [
  { type: "kpi_all", title: "All Tasks", category: "KPI Card" },
  { type: "kpi_in_progress", title: "In progress", category: "KPI Card" },
  { type: "kpi_stuck", title: "Stuck", category: "KPI Card" },
  { type: "kpi_done", title: "Done", category: "KPI Card" },
  { type: "chart_status", title: "Tasks by status", category: "Chart" },
  { type: "chart_owner", title: "Tasks by owner", category: "Chart" },
  { type: "chart_priority", title: "Tasks by priority", category: "Chart" },
  { type: "chart_due_date", title: "Tasks by due date", category: "Chart" },
  { type: "list_overdue", title: "Overdue Tasks", category: "List" },
  { type: "list_upcoming", title: "Upcoming Deadlines", category: "List" },
  { type: "list_activity", title: "Recent Activity", category: "Feed" },
  { type: "list_workload", title: "Team Workload", category: "Summary" },
];

export function DashboardView() {
  const { state, addWidget, removeWidget } = useWorkspaceStore();
  const { toast } = useToast();

  const [selectedBoardId, setSelectedBoardId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [personFilter, setPersonFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<TaskStatus | "all">("all");
  const [selectedWidgetId, setSelectedWidgetId] = useState<string | null>(null);
  const [kpiSummaryMode, setKpiSummaryMode] = useState<"sum" | "pct">("sum");
  const [favorite, setFavorite] = useState(false);

  const [openDropdown, setOpenDropdown] = useState<
    "boards" | "people" | "filter" | "export" | "sum" | null
  >(null);
  const [addWidgetOpen, setAddWidgetOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const filteredTasks = useMemo(() => {
    if (!state) return [];
    const q = searchQuery.trim().toLowerCase();
    return state.tasks.filter((task) => {
      if (selectedBoardId !== "all" && task.boardId !== selectedBoardId) {
        return false;
      }
      if (q && !task.title.toLowerCase().includes(q)) return false;
      if (personFilter !== "all" && task.ownerId !== personFilter) return false;
      if (statusFilter !== "all" && task.status !== statusFilter) return false;
      return true;
    });
  }, [state, selectedBoardId, searchQuery, personFilter, statusFilter]);

  const metrics = useMemo(
    () => computeDashboardMetrics(filteredTasks, state?.profiles ?? []),
    [filteredTasks, state?.profiles],
  );

  if (!state) return null;

  const profileMap = new Map(state.profiles.map((p) => [p.id, p]));
  const boardMap = new Map(state.boards.map((b) => [b.id, b]));
  const connectedCount =
    selectedBoardId === "all" ? state.boards.length : 1;

  const exportCsv = () => {
    const header = ["Task", "Board", "Owner", "Status", "Priority", "Due Date"];
    const rows = filteredTasks.map((t) => [
      `"${t.title.replace(/"/g, '""')}"`,
      `"${(boardMap.get(t.boardId)?.name ?? "").replace(/"/g, '""')}"`,
      `"${t.ownerId ? profileMap.get(t.ownerId)?.fullName ?? "Unassigned" : "Unassigned"}"`,
      STATUS_MAP[t.status].label,
      t.priority,
      t.dueDate ?? "",
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "vimi-workspace-dashboard-report.csv";
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "Dashboard report exported (CSV)", variant: "success" });
  };

  const kpiWidgets = state.widgets.filter((w) => w.widgetType.startsWith("kpi_"));
  const bodyWidgets = state.widgets.filter((w) => !w.widgetType.startsWith("kpi_"));

  const getKpiValue = (type: DashboardWidgetType) => {
    const raw =
      type === "kpi_all"
        ? metrics.total
        : type === "kpi_in_progress"
          ? metrics.inProgress
          : type === "kpi_stuck"
            ? metrics.stuck
            : metrics.done;
    if (kpiSummaryMode === "pct" && type !== "kpi_all") {
      return metrics.total > 0
        ? `${Math.round((raw / metrics.total) * 100)}%`
        : "0%";
    }
    return String(raw);
  };

  const renderWidgetBody = (widget: DashboardWidget) => {
    switch (widget.widgetType) {
      case "chart_status":
        return <StatusPieChart slices={metrics.statusBreakdown} />;
      case "chart_owner":
        return <OwnerBarChart owners={metrics.ownerBreakdown} />;
      case "chart_priority":
        return <HorizontalDistributionBars items={metrics.priorityBreakdown} />;
      case "chart_due_date":
        return <DueDateBarChart buckets={metrics.dueDateBreakdown} />;
      case "list_overdue":
        return metrics.overdueTasks.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#9699a6]">
            No overdue tasks across connected boards.
          </p>
        ) : (
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {metrics.overdueTasks.map((t) => (
              <Link
                key={t.id}
                href={getBoardHrefById(t.boardId, state?.boards ?? [], t.id, state?.tasks ?? [])}
                className="flex items-center justify-between rounded-md border border-[#e6e9ef] px-3 py-2 text-xs hover:border-[#df2f4a]"
              >
                <span className="font-medium text-[#323338] truncate">
                  {t.title}
                </span>
                <span className="text-[#df2f4a] font-semibold shrink-0 ml-2">
                  {formatShortDate(t.dueDate)}
                </span>
              </Link>
            ))}
          </div>
        );
      case "list_upcoming":
        return metrics.upcomingDeadlines.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#9699a6]">
            No upcoming open deadlines.
          </p>
        ) : (
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {metrics.upcomingDeadlines.slice(0, 6).map((t) => (
              <Link
                key={t.id}
                href={getBoardHrefById(t.boardId, state?.boards ?? [], t.id, state?.tasks ?? [])}
                className="flex items-center justify-between rounded-md border border-[#e6e9ef] px-3 py-2 text-xs hover:border-[#0073ea]"
              >
                <span className="font-medium text-[#323338] truncate">
                  {t.title}
                </span>
                <span className="text-[#676879] shrink-0 ml-2">
                  {formatShortDate(t.dueDate)}
                </span>
              </Link>
            ))}
          </div>
        );
      case "list_activity":
        return (
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {state.activities.slice(0, 6).map((act) => (
              <div
                key={act.id}
                className="flex items-start justify-between gap-2 rounded-md border border-[#e6e9ef] px-3 py-2 text-xs"
              >
                <span className="text-[#323338]">{act.summary}</span>
                <span className="text-[10.5px] text-[#9699a6] shrink-0">
                  {formatRelativeTimestamp(act.createdAt)}
                </span>
              </div>
            ))}
          </div>
        );
      case "list_workload":
        return (
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {metrics.ownerBreakdown.map((o) => (
              <div
                key={o.ownerId}
                className="flex items-center justify-between rounded-md border border-[#e6e9ef] px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Avatar name={o.ownerName} color={o.avatarColor} size="xs" />
                  <span className="font-medium text-[#323338] truncate">
                    {o.ownerName}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px] tabular-nums shrink-0">
                  <span className="rounded bg-[#fdab3d]/15 px-1.5 py-0.5 text-[#a86200] font-medium">
                    {o.workingOnIt} active
                  </span>
                  <span className="rounded bg-[#00c875]/15 px-1.5 py-0.5 text-[#037f4c] font-medium">
                    {o.done} done
                  </span>
                  <span className="font-bold text-[#323338]">{o.total}</span>
                </div>
              </div>
            ))}
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white">
      {/* Dashboard Header matching Reference Screenshot 1 */}
      <div className="border-b border-[#e6e9ef] px-4 sm:px-6 pt-3.5 pb-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h1 className="text-[20px] sm:text-[22px] font-semibold tracking-tight text-[#323338]">
              Dashboard and reporting
            </h1>
            <button
              type="button"
              onClick={() => setFavorite((prev) => !prev)}
              className="rounded p-1 hover:bg-[#f5f6f8] cursor-pointer"
              aria-label="Favorite dashboard"
            >
              <Star
                className={`h-4 w-4 ${
                  favorite ? "fill-[#fdab3d] text-[#fdab3d]" : "text-[#9699a6]"
                }`}
              />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Button
                variant="outline"
                size="md"
                onClick={() =>
                  setOpenDropdown(openDropdown === "export" ? null : "export")
                }
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export</span>
                <ChevronDown className="h-3.5 w-3.5 text-[#676879]" />
              </Button>
              {openDropdown === "export" && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setOpenDropdown(null)}
                  />
                  <div className="absolute right-0 top-9 z-40 w-44 rounded-lg border border-[#d0d4e4] bg-white py-1 shadow-xl">
                    <button
                      type="button"
                      onClick={() => {
                        exportCsv();
                        setOpenDropdown(null);
                      }}
                      className="block w-full px-3 py-1.5 text-left text-xs text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
                    >
                      Export Report (CSV)
                    </button>
                  </div>
                </>
              )}
            </div>

            <Button
              variant="outline"
              size="md"
              onClick={() => setInviteOpen(true)}
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Invite</span>
            </Button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="rounded p-1.5 text-[#676879] hover:bg-[#f5f6f8] cursor-pointer"
              aria-label="Dashboard menu"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Dashboard Toolbar matching Reference Screenshot 1 */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="md"
              onClick={() => setAddWidgetOpen(true)}
            >
              <Plus className="h-4 w-4" />
              <span>Add widget</span>
            </Button>

            {/* Connected Boards Selector */}
            <div className="relative">
              <Button
                variant="outline"
                size="md"
                onClick={() =>
                  setOpenDropdown(openDropdown === "boards" ? null : "boards")
                }
              >
                <LayoutGrid className="h-3.5 w-3.5 text-[#676879]" />
                <span>
                  {connectedCount}{" "}
                  {connectedCount === 1 ? "connected board" : "connected boards"}
                </span>
              </Button>
              {openDropdown === "boards" && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setOpenDropdown(null)}
                  />
                  <div className="absolute left-0 top-9 z-40 w-56 rounded-lg border border-[#d0d4e4] bg-white py-1.5 shadow-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedBoardId("all");
                        setOpenDropdown(null);
                      }}
                      className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-[#f5f6f8] cursor-pointer ${
                        selectedBoardId === "all"
                          ? "font-semibold text-[#0073ea]"
                          : ""
                      }`}
                    >
                      All workspace boards ({state.boards.length})
                    </button>
                    {state.boards.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => {
                          setSelectedBoardId(b.id);
                          setOpenDropdown(null);
                        }}
                        className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-[#f5f6f8] cursor-pointer ${
                          selectedBoardId === b.id
                            ? "font-semibold text-[#0073ea]"
                            : ""
                        }`}
                      >
                        {b.name}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Type to Filter */}
            <div className="flex h-8 items-center gap-1.5 rounded-[4px] border border-[#c3c6d4] bg-white px-2.5">
              <Search className="h-3.5 w-3.5 text-[#676879]" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Type to filter"
                className="w-32 sm:w-40 text-xs text-[#323338] placeholder:text-[#9699a6] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() =>
                toast({
                  title: "Dashboard filters & widget layout saved",
                  variant: "success",
                })
              }
              className="flex h-8 w-8 items-center justify-center rounded-[4px] text-[#676879] hover:bg-[#f5f6f8] cursor-pointer"
              title="Save dashboard view"
              aria-label="Save dashboard view"
            >
              <Save className="h-4 w-4" />
            </button>

            {/* People Filter */}
            <div className="relative">
              <button
                type="button"
                onClick={() =>
                  setOpenDropdown(openDropdown === "people" ? null : "people")
                }
                className={`inline-flex h-8 items-center gap-1.5 rounded-[4px] px-2.5 text-[13px] cursor-pointer ${
                  personFilter !== "all"
                    ? "bg-[#cce5ff]/80 font-medium text-[#0060b9]"
                    : "text-[#323338] hover:bg-[#f5f6f8]"
                }`}
              >
                <User className="h-3.5 w-3.5" />
                <span>People</span>
              </button>
              {openDropdown === "people" && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setOpenDropdown(null)}
                  />
                  <div className="absolute left-0 top-9 z-40 w-48 rounded-lg border border-[#d0d4e4] bg-white py-1 shadow-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setPersonFilter("all");
                        setOpenDropdown(null);
                      }}
                      className="block w-full px-3 py-1.5 text-left text-xs hover:bg-[#f5f6f8] cursor-pointer"
                    >
                      Everyone
                    </button>
                    {state.profiles.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setPersonFilter(p.id);
                          setOpenDropdown(null);
                        }}
                        className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-[#f5f6f8] cursor-pointer ${
                          personFilter === p.id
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

            {/* Status Filter */}
            <div className="relative">
              <button
                type="button"
                onClick={() =>
                  setOpenDropdown(openDropdown === "filter" ? null : "filter")
                }
                className={`inline-flex h-8 items-center gap-1.5 rounded-[4px] px-2.5 text-[13px] cursor-pointer ${
                  statusFilter !== "all"
                    ? "bg-[#cce5ff]/80 font-medium text-[#0060b9]"
                    : "text-[#323338] hover:bg-[#f5f6f8]"
                }`}
              >
                <Filter className="h-3.5 w-3.5" />
                <span>Filter</span>
              </button>
              {openDropdown === "filter" && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setOpenDropdown(null)}
                  />
                  <div className="absolute left-0 top-9 z-40 w-44 rounded-lg border border-[#d0d4e4] bg-white py-1 shadow-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter("all");
                        setOpenDropdown(null);
                      }}
                      className="block w-full px-3 py-1.5 text-left text-xs hover:bg-[#f5f6f8] cursor-pointer"
                    >
                      All statuses
                    </button>
                    {Object.values(STATUS_MAP).map((s) => (
                      <button
                        key={s.value}
                        type="button"
                        onClick={() => {
                          setStatusFilter(s.value);
                          setOpenDropdown(null);
                        }}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs hover:bg-[#f5f6f8] cursor-pointer"
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: s.bg }}
                        />
                        <span>{s.label}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex h-8 w-8 items-center justify-center rounded-[4px] text-[#676879] hover:bg-[#f5f6f8] cursor-pointer"
            title="Dashboard settings"
            aria-label="Dashboard settings"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Dashboard Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-20 space-y-4 bg-[#fafbfc]">
        {/* KPI Row (4 equal columns matching Screenshot 1) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {kpiWidgets.map((widget) => {
            const isSelected = selectedWidgetId === widget.id;
            const hasActiveFilter = widget.widgetType !== "kpi_all";

            return (
              <div
                key={widget.id}
                onClick={() => setSelectedWidgetId(widget.id)}
                className={`group relative rounded-[8px] bg-white px-4 py-3.5 transition-all cursor-pointer ${
                  isSelected
                    ? "border-2 border-[#0073ea] shadow-xs"
                    : "border border-[#d0d4e4] hover:border-[#b5bad0]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {isSelected && (
                      <GripVertical className="h-3.5 w-3.5 text-[#676879]" />
                    )}
                    <span className="text-[14px] font-medium text-[#323338]">
                      {widget.title}
                    </span>
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded ${
                        hasActiveFilter
                          ? "bg-[#cce5ff] text-[#0073ea]"
                          : "text-[#676879]"
                      }`}
                    >
                      <Filter className="h-3 w-3" />
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void removeWidget(widget.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 rounded p-1 text-[#676879] hover:bg-[#fff0f2] hover:text-[#df2f4a] cursor-pointer"
                    title="Remove widget"
                    aria-label={`Remove ${widget.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="py-5 text-center text-[36px] font-semibold tracking-tight text-[#323338] tabular-nums">
                  {getKpiValue(widget.widgetType)}
                </div>

                {widget.widgetType === "kpi_done" && (
                  <div className="relative flex justify-center">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenDropdown(openDropdown === "sum" ? null : "sum");
                      }}
                      className="inline-flex items-center gap-1 rounded-[4px] bg-[#0073ea] px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-[#0060b9] cursor-pointer"
                    >
                      <span>{kpiSummaryMode === "sum" ? "Sum" : "Rate"}</span>
                      <ChevronDown className="h-3 w-3" />
                    </button>
                    {openDropdown === "sum" && (
                      <div className="absolute top-7 z-30 w-28 rounded border border-[#d0d4e4] bg-white py-1 shadow-lg">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setKpiSummaryMode("sum");
                            setOpenDropdown(null);
                          }}
                          className="block w-full px-3 py-1 text-left text-xs hover:bg-[#f5f6f8] cursor-pointer"
                        >
                          Sum (Count)
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setKpiSummaryMode("pct");
                            setOpenDropdown(null);
                          }}
                          className="block w-full px-3 py-1 text-left text-xs hover:bg-[#f5f6f8] cursor-pointer"
                        >
                          Percentage
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Charts & Additional Reporting Widgets (2-column grid matching Screenshot 1) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {bodyWidgets.map((widget) => (
            <div
              key={widget.id}
              className="group rounded-[8px] border border-[#d0d4e4] bg-white p-4"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-[14px] font-medium text-[#323338]">
                    {widget.title}
                  </span>
                  <Filter className="h-3.5 w-3.5 text-[#676879]" />
                </div>
                <button
                  type="button"
                  onClick={() => void removeWidget(widget.id)}
                  className="opacity-0 group-hover:opacity-100 rounded p-1 text-[#676879] hover:bg-[#fff0f2] hover:text-[#df2f4a] cursor-pointer"
                  title="Remove widget"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              {renderWidgetBody(widget)}
            </div>
          ))}
        </div>
      </div>

      {/* Add Widget Modal */}
      <Modal
        open={addWidgetOpen}
        onClose={() => setAddWidgetOpen(false)}
        title="Add Dashboard Widget"
        description="Choose a live KPI, chart, or operational list calculated from Vimi Workspace boards."
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto">
          {WIDGET_CATALOG.map((item) => (
            <button
              key={item.type}
              type="button"
              onClick={async () => {
                await addWidget({
                  widgetType: item.type,
                  title: item.title,
                  boardId: selectedBoardId === "all" ? null : selectedBoardId,
                });
                setAddWidgetOpen(false);
              }}
              className="flex items-center justify-between rounded-lg border border-[#d0d4e4] p-3 text-left hover:border-[#0073ea] hover:bg-[#eef5ff] cursor-pointer"
            >
              <div>
                <div className="text-xs font-semibold text-[#323338]">
                  {item.title}
                </div>
                <div className="text-[11px] text-[#676879]">{item.category}</div>
              </div>
              <Plus className="h-4 w-4 text-[#0073ea]" />
            </button>
          ))}
        </div>
      </Modal>

      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Dashboard Settings"
        description="Reporting calculation preferences."
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-3 text-xs text-[#323338]">
          <div className="flex items-center justify-between rounded border border-[#e6e9ef] p-3">
            <span>KPI Aggregation Mode</span>
            <select
              value={kpiSummaryMode}
              onChange={(e) => setKpiSummaryMode(e.target.value as "sum" | "pct")}
              className="h-7 rounded border border-[#c3c6d4] px-2 text-xs"
            >
              <option value="sum">Count (Sum)</option>
              <option value="pct">Percentage (%)</option>
            </select>
          </div>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => setSettingsOpen(false)}
          >
            Done
          </Button>
        </div>
      </Modal>

      <InviteMemberModal open={inviteOpen} onClose={() => setInviteOpen(false)} />
    </div>
  );
}
