"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Plus,
  Table2,
  Zap,
} from "lucide-react";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { STATUS_MAP } from "@/config/statuses";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar } from "@/components/ui/avatar";
import {
  formatRelativeTimestamp,
  formatShortDate,
  isTaskDueToday,
  isTaskOverdue,
} from "@/lib/utils/dates";
import { getBoardHref, getBoardHrefById } from "@/lib/utils/slugs";

export default function WorkspaceHomePage() {
  const { state, currentUser, createTask } = useWorkspaceStore();
  const [quickTitle, setQuickTitle] = useState("");
  const [quickBoardId, setQuickBoardId] = useState("");
  const [quickDueDate, setQuickDueDate] = useState("");

  const activeBoardId = quickBoardId || state?.boards[0]?.id || "";
  const defaultGroup = useMemo(
    () => state?.groups.find((g) => g.boardId === activeBoardId),
    [state?.groups, activeBoardId],
  );

  const metrics = useMemo(() => {
    if (!state) {
      return {
        myTasks: [],
        dueToday: [],
        overdue: [],
        inProgress: [],
      };
    }
    const uid = currentUser?.id;
    const isAdmin =
      currentUser?.role === "admin" || currentUser?.role === "super_admin";
    const myTasks = state.tasks.filter(
      (t) =>
        t.ownerId === uid ||
        t.createdBy === uid ||
        (uid ? t.assigneeIds.includes(uid) : false),
    );
    const scopeTasks = isAdmin ? state.tasks : myTasks;
    const dueToday = scopeTasks.filter(
      (t) => t.status !== "done" && isTaskDueToday(t.dueDate),
    );
    const overdue = scopeTasks.filter((t) =>
      isTaskOverdue(t.dueDate, t.status),
    );
    const inProgress = scopeTasks.filter(
      (t) => t.status === "working_on_it",
    );
    return { myTasks, dueToday, overdue, inProgress };
  }, [state, currentUser?.id, currentUser?.role]);

  if (!state) return null;

  const boardMap = new Map(state.boards.map((b) => [b.id, b]));
  const profileMap = new Map(state.profiles.map((p) => [p.id, p]));

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim() || !activeBoardId || !defaultGroup) return;
    await createTask({
      boardId: activeBoardId,
      groupId: defaultGroup.id,
      title: quickTitle.trim(),
      ownerId: currentUser?.id ?? null,
      assigneeIds: currentUser ? [currentUser.id] : [],
      dueDate: quickDueDate || null,
    });
    setQuickTitle("");
    setQuickDueDate("");
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#fafbfc] p-5 sm:p-7 pb-20 space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[10px] border border-[#d0d4e4] bg-white px-5 py-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[#0073ea]">
            Vimi Magic · Internal Operations
          </div>
          <h1 className="mt-0.5 text-xl font-semibold text-[#323338]">
            Good day, {currentUser?.fullName?.split(" ")[0] ?? "Team"}
          </h1>
          <p className="text-xs text-[#676879] mt-0.5">
            Plan. Manage. Deliver. — Real-time overview of your Vimi Workspace.
          </p>
        </div>
        {state.boards[0] && (
          <Link href={getBoardHref(state.boards[0], state.boards)}>
            <Button variant="primary">
              Open Primary Board
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        )}
      </div>

      {/* Quick KPI Overview Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-[8px] border border-[#d0d4e4] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#676879]">
            <span>My Assigned Tasks</span>
            <CheckCircle2 className="h-4 w-4 text-[#0073ea]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[#323338] tabular-nums">
            {metrics.myTasks.length}
          </div>
        </div>
        <div className="rounded-[8px] border border-[#d0d4e4] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#676879]">
            <span>Due Today</span>
            <CalendarClock className="h-4 w-4 text-[#fdab3d]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[#323338] tabular-nums">
            {metrics.dueToday.length}
          </div>
        </div>
        <div className="rounded-[8px] border border-[#d0d4e4] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#676879]">
            <span>Overdue Tasks</span>
            <AlertTriangle className="h-4 w-4 text-[#df2f4a]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[#df2f4a] tabular-nums">
            {metrics.overdue.length}
          </div>
        </div>
        <div className="rounded-[8px] border border-[#d0d4e4] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#676879]">
            <span>In Progress</span>
            <Clock className="h-4 w-4 text-[#00c875]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[#323338] tabular-nums">
            {metrics.inProgress.length}
          </div>
        </div>
      </div>

      {/* Quick Task Creation Bar */}
      <form
        onSubmit={handleQuickCreate}
        className="rounded-[8px] border border-[#d0d4e4] bg-white p-4 space-y-3"
      >
        <div className="text-xs font-semibold text-[#323338] flex items-center gap-1.5">
          <Zap className="h-3.5 w-3.5 text-[#0073ea]" />
          Quick Task Creation
        </div>
        <div className="flex flex-wrap gap-2">
          <Input
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder="What needs to get done?"
            className="flex-1 min-w-[220px]"
          />
          <select
            value={activeBoardId}
            onChange={(e) => setQuickBoardId(e.target.value)}
            className="h-8 rounded-[4px] border border-[#c3c6d4] bg-white px-2.5 text-xs text-[#323338]"
          >
            {state.boards.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={quickDueDate}
            onChange={(e) => setQuickDueDate(e.target.value)}
            className="h-8 rounded-[4px] border border-[#c3c6d4] bg-white px-2.5 text-xs text-[#323338]"
          />
          <Button type="submit" variant="primary" disabled={!quickTitle.trim()}>
            <Plus className="h-3.5 w-3.5" />
            Add Task
          </Button>
        </div>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* My Assigned Tasks & Overdue */}
        <div className="lg:col-span-2 rounded-[8px] border border-[#d0d4e4] bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#323338]">
              My Assigned & Priority Tasks
            </h2>
            <Link
              href="/my-work"
              className="text-xs font-medium text-[#0073ea] hover:underline"
            >
              View all in My Work →
            </Link>
          </div>
          <div className="divide-y divide-[#e6e9ef]">
            {(metrics.myTasks.length > 0 ? metrics.myTasks : state.tasks)
              .slice(0, 6)
              .map((task) => {
                const status = STATUS_MAP[task.status];
                const board = boardMap.get(task.boardId);
                return (
                  <Link
                    key={task.id}
                    href={getBoardHrefById(task.boardId, state.boards, task.id, state.tasks)}
                    className="flex items-center justify-between gap-3 py-2.5 px-2 rounded hover:bg-[#f5f6f8]"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-[#323338] truncate">
                        {task.title}
                      </div>
                      <div className="text-[11px] text-[#676879]">
                        {board?.name ?? "Board"}
                        {task.dueDate
                          ? ` · Due ${formatShortDate(task.dueDate)}`
                          : ""}
                      </div>
                    </div>
                    <span
                      className="rounded px-2.5 py-0.5 text-[11px] font-medium text-white shrink-0"
                      style={{ backgroundColor: status.bg }}
                    >
                      {status.label}
                    </span>
                  </Link>
                );
              })}
          </div>
        </div>

        {/* Recently Updated Boards */}
        <div className="rounded-[8px] border border-[#d0d4e4] bg-white p-4 space-y-3">
          <h2 className="text-sm font-semibold text-[#323338]">
            Recently Updated Boards
          </h2>
          <div className="space-y-2">
            {state.boards.map((board) => {
              const count = state.tasks.filter(
                (t) => t.boardId === board.id,
              ).length;
              return (
                <Link
                  key={board.id}
                  href={getBoardHref(board, state.boards)}
                  className="flex items-center justify-between rounded-md border border-[#e6e9ef] px-3 py-2.5 hover:border-[#0073ea] hover:bg-[#eef5ff]/40 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Table2
                      className="h-4 w-4 shrink-0"
                      style={{ color: board.color }}
                    />
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-[#323338] truncate">
                        {board.name}
                      </div>
                      <div className="text-[11px] text-[#676879]">
                        {count} {count === 1 ? "task" : "tasks"}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-[#9699a6]" />
                </Link>
              );
            })}
          </div>

          <div className="pt-2 border-t border-[#e6e9ef]">
            <h3 className="text-xs font-semibold text-[#323338] mb-2">
              Team Activity
            </h3>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {state.activities.slice(0, 5).map((act) => {
                const actor = profileMap.get(act.actorId);
                return (
                  <div key={act.id} className="flex items-start gap-2 text-xs">
                    <Avatar
                      name={actor?.fullName ?? "Vimi"}
                      color={actor?.avatarColor}
                      size="xs"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[#323338] leading-snug">{act.summary}</p>
                      <span className="text-[10.5px] text-[#9699a6]">
                        {formatRelativeTimestamp(act.createdAt)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
