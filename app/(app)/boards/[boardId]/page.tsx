"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { LayoutList } from "lucide-react";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { useToast } from "@/hooks/useToast";
import { BoardHeader } from "@/components/board/BoardHeader";
import { BoardToolbar } from "@/components/board/BoardToolbar";
import { BoardTable, type DisplayGroup } from "@/components/board/BoardTable";
import { KanbanBoard } from "@/components/kanban/KanbanBoard";
import { TaskDetailDrawer } from "@/components/tasks/TaskDetailDrawer";
import { NewTaskModal } from "@/components/tasks/NewTaskModal";
import { InviteMemberModal } from "@/components/team/InviteMemberModal";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/common/States";
import { filterAndSortTasks } from "@/lib/services/dashboard-service";
import {
  findBoardBySlugOrId,
  findTaskBySlugOrId,
  getBoardHref,
} from "@/lib/utils/slugs";
import {
  GROUP_COLORS,
  PRIORITY_MAP,
  STATUS_MAP,
  TASK_PRIORITIES,
  TASK_STATUSES,
} from "@/config/statuses";
import type { BoardViewMode, TaskFilterState } from "@/types/domain";

function BoardPageContent() {
  const params = useParams<{ boardId: string }>();
  const searchParams = useSearchParams();
  const { state, updateBoard, updateGroup, createGroup } = useWorkspaceStore();
  const { toast } = useToast();

  const taskParam = searchParams.get("task");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [newGroupTitle, setNewGroupTitle] = useState("");
  const [newGroupColor, setNewGroupColor] = useState("#0073ea");
  const [filters, setFilters] = useState<TaskFilterState>({
    search: "",
    personId: "all",
    status: "all",
    priority: "all",
    groupId: "all",
    dueFilter: "all",
    sortBy: "position",
    sortDir: "asc",
    groupBy: "group",
  });

  const board = useMemo(
    () => findBoardBySlugOrId(state?.boards ?? [], params.boardId),
    [state?.boards, params.boardId],
  );
  const resolvedBoardId = board?.id ?? null;

  const boardGroups = useMemo(
    () =>
      (state?.groups ?? [])
        .filter((g) => g.boardId === resolvedBoardId)
        .sort((a, b) => a.position - b.position),
    [state?.groups, resolvedBoardId],
  );

  const boardTasks = useMemo(
    () => (state?.tasks ?? []).filter((t) => t.boardId === resolvedBoardId),
    [state?.tasks, resolvedBoardId],
  );

  // Resolve ?task=<slug-or-id> whenever URL query param changes
  useEffect(() => {
    if (!taskParam || !board) return;
    const matched = findTaskBySlugOrId(boardTasks, taskParam);
    if (!matched) return;
    const timer = setTimeout(() => {
      setSelectedTaskId(matched.id);
    }, 0);
    return () => clearTimeout(timer);
  }, [taskParam, board, boardTasks]);

  // Canonicalize legacy UUID URLs in the address bar to clean readable slugs
  useEffect(() => {
    if (!state || !board) return;
    const matchedTask = taskParam
      ? findTaskBySlugOrId(boardTasks, taskParam) ?? null
      : null;
    const canonical = getBoardHref(board, state.boards, matchedTask, state.tasks);
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== canonical) {
      window.history.replaceState(null, "", canonical);
    }
  }, [state, board, boardTasks, taskParam]);

  const handleSelectTask = (taskId: string) => {
    setSelectedTaskId(taskId);
    if (!state || !board) return;
    const task = boardTasks.find((t) => t.id === taskId) ?? null;
    const nextUrl = getBoardHref(board, state.boards, task, state.tasks);
    window.history.replaceState(null, "", nextUrl);
  };

  const handleCloseTaskDrawer = () => {
    setSelectedTaskId(null);
    if (!state || !board) return;
    window.history.replaceState(null, "", getBoardHref(board, state.boards));
  };

  const filteredTasks = useMemo(
    () => filterAndSortTasks(boardTasks, filters),
    [boardTasks, filters],
  );

  const displayGroups: DisplayGroup[] = useMemo(() => {
    if (filters.groupBy === "group") {
      return boardGroups
        .filter((g) => filters.groupId === "all" || g.id === filters.groupId)
        .map((g) => ({
          id: g.id,
          title: g.title,
          color: g.color,
          isCollapsed: g.isCollapsed,
          isRealGroup: true,
          tasks: filteredTasks.filter((t) => t.groupId === g.id),
        }));
    }

    if (filters.groupBy === "status") {
      return TASK_STATUSES.map((s) => ({
        id: `status-${s.value}`,
        title: s.label,
        color: s.bg,
        isCollapsed: false,
        isRealGroup: false,
        tasks: filteredTasks.filter((t) => t.status === s.value),
      }));
    }

    if (filters.groupBy === "priority") {
      return TASK_PRIORITIES.map((p) => ({
        id: `priority-${p.value}`,
        title: p.label,
        color: p.bg,
        isCollapsed: false,
        isRealGroup: false,
        tasks: filteredTasks.filter((t) => t.priority === p.value),
      }));
    }

    // Group by owner
    const profileGroups: DisplayGroup[] = (state?.profiles ?? []).map((p) => ({
      id: `owner-${p.id}`,
      title: p.fullName,
      color: p.avatarColor,
      isCollapsed: false,
      isRealGroup: false,
      tasks: filteredTasks.filter((t) => t.ownerId === p.id),
    }));
    profileGroups.push({
      id: "owner-unassigned",
      title: "Unassigned",
      color: "#9699a6",
      isCollapsed: false,
      isRealGroup: false,
      tasks: filteredTasks.filter((t) => !t.ownerId),
    });
    return profileGroups.filter((g) => g.tasks.length > 0);
  }, [filters.groupBy, filters.groupId, boardGroups, filteredTasks, state?.profiles]);

  if (!state) return null;

  if (!board) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <EmptyState
          icon={<LayoutList className="h-5 w-5" />}
          title="Board not found"
          description="Select another board from the workspace sidebar or create a new one."
        />
      </div>
    );
  }

  const activeTask =
    state.tasks.find((t) => t.id === selectedTaskId) ?? null;
  const allCollapsed =
    boardGroups.length > 0 && boardGroups.every((g) => g.isCollapsed);

  const handleToggleCollapseAll = async () => {
    const next = !allCollapsed;
    for (const group of boardGroups) {
      await updateGroup({ id: group.id, isCollapsed: next });
    }
  };

  const handleExportCsv = () => {
    const profileMap = new Map(state.profiles.map((p) => [p.id, p.fullName]));
    const header = ["Task", "Owner", "Status", "Priority", "Due Date"];
    const rows = filteredTasks.map((t) => [
      `"${t.title.replace(/"/g, '""')}"`,
      `"${t.ownerId ? profileMap.get(t.ownerId) ?? "" : "Unassigned"}"`,
      STATUS_MAP[t.status].label,
      PRIORITY_MAP[t.priority].label,
      t.dueDate ?? "",
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${board.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast({ title: "Board exported to CSV", variant: "success" });
  };

  const handleChangeView = (view: BoardViewMode) => {
    void updateBoard({ id: board.id, activeView: view });
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white">
      <BoardHeader
        board={board}
        activeView={board.activeView}
        onChangeView={handleChangeView}
        onOpenInvite={() => setInviteOpen(true)}
        onOpenNewGroup={() => setNewGroupOpen(true)}
      />

      <BoardToolbar
        filters={filters}
        onChangeFilters={setFilters}
        groups={boardGroups}
        profiles={state.profiles}
        visibleColumns={board.visibleColumns}
        onChangeVisibleColumns={(visibleColumns) =>
          void updateBoard({ id: board.id, visibleColumns })
        }
        allCollapsed={allCollapsed}
        onToggleCollapseAll={() => void handleToggleCollapseAll()}
        onNewTask={() => setNewTaskOpen(true)}
        onNewGroup={() => setNewGroupOpen(true)}
        onExportCsv={handleExportCsv}
      />

      {board.activeView === "kanban" ? (
        <KanbanBoard
          boardId={board.id}
          defaultGroupId={boardGroups[0]?.id ?? ""}
          tasks={filteredTasks}
          profiles={state.profiles}
          onSelectTask={handleSelectTask}
        />
      ) : (
        <BoardTable
          boardId={board.id}
          groups={displayGroups}
          allBoardGroups={boardGroups}
          visibleColumns={board.visibleColumns}
          profiles={state.profiles}
          onSelectTask={handleSelectTask}
        />
      )}

      <TaskDetailDrawer
        task={activeTask}
        onClose={handleCloseTaskDrawer}
      />

      <NewTaskModal
        open={newTaskOpen}
        onClose={() => setNewTaskOpen(false)}
        boardId={board.id}
        groups={boardGroups}
      />

      <InviteMemberModal open={inviteOpen} onClose={() => setInviteOpen(false)} />

      {/* Create Group Modal */}
      <Modal
        open={newGroupOpen}
        onClose={() => setNewGroupOpen(false)}
        title="Add New Group"
        maxWidthClass="max-w-sm"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newGroupTitle.trim()) return;
            await createGroup({
              boardId: board.id,
              title: newGroupTitle.trim(),
              color: newGroupColor,
            });
            setNewGroupTitle("");
            setNewGroupOpen(false);
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Group Title
            </label>
            <Input
              autoFocus
              required
              placeholder="e.g. Client Review"
              value={newGroupTitle}
              onChange={(e) => setNewGroupTitle(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1.5">
              Indicator Color
            </label>
            <div className="flex gap-2">
              {GROUP_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setNewGroupColor(color)}
                  className={`h-6 w-6 rounded-full cursor-pointer ${
                    newGroupColor === color
                      ? "ring-2 ring-offset-2 ring-[#323338]"
                      : ""
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setNewGroupOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Create Group
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function BoardPage() {
  return (
    <Suspense fallback={<div className="flex-1 bg-white" />}>
      <BoardPageContent />
    </Suspense>
  );
}
