"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Bell,
  CalendarCheck2,
  CheckCheck,
  CheckCircle2,
  MessageSquarePlus,
  Plus,
  ShieldCheck,
  UserCog,
} from "lucide-react";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { TaskDetailDrawer } from "@/components/tasks/TaskDetailDrawer";
import { STATUS_MAP, TASK_PRIORITIES, TASK_STATUSES } from "@/config/statuses";
import {
  formatRelativeTimestamp,
  formatShortDate,
  isTaskDueToday,
  isTaskOverdue,
} from "@/lib/utils/dates";
import { getBoardHref } from "@/lib/utils/slugs";
import type {
  DailyCheckinStatus,
  TaskPriority,
  TaskStatus,
} from "@/types/domain";

const CHECKIN_OPTIONS: Array<{
  value: DailyCheckinStatus;
  title: string;
  subtitle: string;
}> = [
  {
    value: "working",
    title: "Working",
    subtitle: "I have tasks to complete.",
  },
  {
    value: "no_work",
    title: "No Work Assigned",
    subtitle: "I need work allocated (notifies admins).",
  },
  {
    value: "blocked",
    title: "Blocked",
    subtitle: "I need instructions or approval (notifies admins).",
  },
  {
    value: "on_leave",
    title: "On Leave",
    subtitle: "I am on approved leave (requires admin approval).",
  },
];

export default function MyWorkPage() {
  const {
    state,
    currentUser,
    updateTask,
    createEmployeeTask,
    submitDailyCheckin,
    updateSelfProfile,
    markNotificationRead,
  } = useWorkspaceStore();

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [addTaskOpen, setAddTaskOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  // Employee self-task modal state
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newPriority, setNewPriority] = useState<TaskPriority>("medium");
  const [newDueDate, setNewDueDate] = useState("");
  const [newBoardId, setNewBoardId] = useState("");
  const [newFile, setNewFile] = useState<File | null>(null);
  const [creatingTask, setCreatingTask] = useState(false);

  // Daily check-in state
  const today = new Date().toISOString().slice(0, 10);
  const [checkinStatus, setCheckinStatus] =
    useState<DailyCheckinStatus>("working");
  const [checkinNote, setCheckinNote] = useState("");
  const [submittingCheckin, setSubmittingCheckin] = useState(false);

  // Permitted self-profile edit state
  const [profileName, setProfileName] = useState("");
  const [profileDesignation, setProfileDesignation] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const isAdmin =
    currentUser?.role === "admin" || currentUser?.role === "super_admin";
  const uid = currentUser?.id ?? "";

  const myTasks = useMemo(() => {
    if (!state) return [];
    return state.tasks.filter(
      (t) =>
        t.ownerId === uid ||
        t.assigneeIds.includes(uid) ||
        t.createdBy === uid,
    );
  }, [state, uid]);

  const todayCheckin = useMemo(
    () =>
      (state?.checkins ?? []).find(
        (c) => c.employeeId === uid && c.checkinDate === today,
      ) ?? null,
    [state?.checkins, uid, today],
  );

  const hasApprovedLeaveToday = useMemo(
    () =>
      (state?.leaveRecords ?? []).some(
        (l) =>
          l.employeeId === uid &&
          l.leaveDate === today &&
          l.status === "approved",
      ),
    [state?.leaveRecords, uid, today],
  );

  const sections = useMemo(() => {
    return [
      {
        id: "overdue",
        title: "Overdue",
        color: "#df2f4a",
        tasks: myTasks.filter((t) => isTaskOverdue(t.dueDate, t.status)),
      },
      {
        id: "today",
        title: "Today",
        color: "#fdab3d",
        tasks: myTasks.filter(
          (t) => t.status !== "done" && isTaskDueToday(t.dueDate),
        ),
      },
      {
        id: "upcoming",
        title: "Upcoming & Open",
        color: "#0073ea",
        tasks: myTasks.filter(
          (t) =>
            t.status !== "done" &&
            !isTaskOverdue(t.dueDate, t.status) &&
            !isTaskDueToday(t.dueDate),
        ),
      },
      {
        id: "done",
        title: "Completed",
        color: "#00c875",
        tasks: myTasks.filter((t) => t.status === "done"),
      },
    ];
  }, [myTasks]);

  if (!state) return null;

  const boardMap = new Map(state.boards.map((b) => [b.id, b]));
  const selectedTask =
    state.tasks.find((t) => t.id === selectedTaskId) ?? null;
  const myNotifications = state.notifications.filter(
    (n) => n.recipientId === uid,
  );
  const myTaskIds = new Set(myTasks.map((t) => t.id));
  const myActivities = state.activities
    .filter((a) => a.actorId === uid || (a.taskId && myTaskIds.has(a.taskId)))
    .slice(0, 12);

  const handleOpenProfile = () => {
    setProfileName(currentUser?.fullName ?? "");
    setProfileDesignation(currentUser?.designation ?? "");
    setProfileOpen(true);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#fafbfc] p-5 sm:p-7 pb-20 space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#d0d4e4] bg-white px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#eef5ff] flex items-center justify-center text-[#0073ea]">
            <CalendarCheck2 className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0073ea]">
              Vimi Magic · Employee Workspace
            </div>
            <h1 className="text-xl font-semibold text-[#323338]">
              My Work & Daily Check-In
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={handleOpenProfile}>
            <UserCog className="h-3.5 w-3.5" />
            Edit Profile
          </Button>
          <Button
            variant="primary"
            data-testid="employee-add-task-btn"
            onClick={() => {
              setNewBoardId(state.boards[0]?.id ?? "");
              setAddTaskOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add Task
          </Button>
        </div>
      </div>

      {/* Personal Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-4">
          <div className="text-xs font-medium text-[#676879]">Assigned to Me</div>
          <div className="mt-1.5 text-2xl font-bold text-[#323338]">
            {myTasks.length}
          </div>
        </div>
        <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-4">
          <div className="text-xs font-medium text-[#676879]">Due Today</div>
          <div className="mt-1.5 text-2xl font-bold text-[#fdab3d]">
            {sections[1]?.tasks.length ?? 0}
          </div>
        </div>
        <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-4">
          <div className="text-xs font-medium text-[#676879]">Overdue</div>
          <div className="mt-1.5 text-2xl font-bold text-[#df2f4a]">
            {sections[0]?.tasks.length ?? 0}
          </div>
        </div>
        <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-4">
          <div className="text-xs font-medium text-[#676879]">Completed</div>
          <div className="mt-1.5 text-2xl font-bold text-[#00c875]">
            {sections[3]?.tasks.length ?? 0}
          </div>
        </div>
      </div>

      {/* Daily Work Check-In Card */}
      <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#323338]">
              Daily Work Check-In ({today})
            </h2>
            <p className="text-xs text-[#676879]">
              Keep your administrator informed about your daily workload, blockers, or approved leave.
            </p>
          </div>
          {todayCheckin && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#00c875]/15 px-3 py-1 text-xs font-semibold text-[#037f4c]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Checked in as{" "}
              {CHECKIN_OPTIONS.find((o) => o.value === todayCheckin.status)
                ?.title ?? todayCheckin.status}
            </span>
          )}
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSubmittingCheckin(true);
            await submitDailyCheckin({
              status: checkinStatus,
              note: checkinNote.trim(),
              checkinDate: today,
            });
            setSubmittingCheckin(false);
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {CHECKIN_OPTIONS.map((opt) => {
              const disabledLeave =
                opt.value === "on_leave" && !hasApprovedLeaveToday && !isAdmin;
              const selected = checkinStatus === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={disabledLeave}
                  onClick={() => setCheckinStatus(opt.value)}
                  className={`rounded-lg border p-3 text-left transition-colors ${
                    selected
                      ? "border-[#0073ea] bg-[#eef5ff]"
                      : "border-[#e6e9ef] bg-white hover:bg-[#f8f9fc]"
                  } disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer`}
                >
                  <div className="text-xs font-semibold text-[#323338]">
                    {opt.title}
                  </div>
                  <div className="text-[11px] text-[#676879] mt-0.5">
                    {disabledLeave
                      ? "Requires admin-approved leave record for today"
                      : opt.subtitle}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <Input
              value={checkinNote}
              onChange={(e) => setCheckinNote(e.target.value)}
              placeholder="Optional daily status note (e.g., waiting on creative signoff)..."
              className="flex-1"
            />
            <Button
              type="submit"
              variant="primary"
              disabled={submittingCheckin}
            >
              {submittingCheckin ? "Saving..." : "Submit Check-In"}
            </Button>
          </div>
        </form>
      </div>

      {/* Grouped Task Sections */}
      <div className="space-y-4">
        {sections.map((section) => (
          <div
            key={section.id}
            className="rounded-[8px] border border-[#d0d4e4] bg-white overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-[#e6e9ef] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span
                  className="h-3.5 w-1.5 rounded-full"
                  style={{ backgroundColor: section.color }}
                />
                <span className="text-sm font-semibold text-[#323338]">
                  {section.title}
                </span>
                <span className="text-xs text-[#9699a6]">
                  {section.tasks.length}
                </span>
              </div>
            </div>

            {section.tasks.length === 0 ? (
              <div className="px-4 py-4 text-xs text-[#9699a6]">
                No tasks in {section.title}.
              </div>
            ) : (
              <div className="divide-y divide-[#e6e9ef]">
                {section.tasks.map((task) => {
                  const board = boardMap.get(task.boardId);
                  return (
                    <div
                      key={task.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 hover:bg-[#f8f9fc]"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedTaskId(task.id)}
                            className="text-[13px] font-medium text-[#323338] hover:text-[#0073ea] truncate cursor-pointer text-left"
                          >
                            {task.title}
                          </button>
                          {task.approvalStatus === "pending_review" && (
                            <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              Pending Admin Review
                            </span>
                          )}
                          {task.approvalStatus === "approved" && (
                            <span className="rounded bg-[#00c875]/15 px-2 py-0.5 text-[10px] font-semibold text-[#037f4c]">
                              Confirmed
                            </span>
                          )}
                          {task.approvalStatus === "changes_requested" && (
                            <span className="rounded bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                              Changes Requested
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#676879]">
                          {board ? (
                            <Link
                              href={getBoardHref(board, state.boards)}
                              className="hover:text-[#0073ea] hover:underline"
                            >
                              {board.name}
                            </Link>
                          ) : (
                            "Workspace Task"
                          )}
                          {task.dueDate
                            ? ` · Due ${formatShortDate(task.dueDate)}`
                            : ""}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedTaskId(task.id)}
                          className="rounded p-1.5 text-[#676879] hover:bg-[#eef5ff] hover:text-[#0073ea] cursor-pointer"
                          title="Open comments & attachments"
                        >
                          <MessageSquarePlus className="h-4 w-4" />
                        </button>
                        <select
                          aria-label={`Status for ${task.title}`}
                          value={task.status}
                          onChange={(e) =>
                            void updateTask({
                              id: task.id,
                              status: e.target.value as TaskStatus,
                            })
                          }
                          className="h-7 rounded px-2 text-xs font-medium text-white cursor-pointer"
                          style={{ backgroundColor: STATUS_MAP[task.status].bg }}
                        >
                          {TASK_STATUSES.map((s) => (
                            <option
                              key={s.value}
                              value={s.value}
                              className="bg-white text-[#323338]"
                            >
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Authorized Boards + Notifications + Personal Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#0073ea]" />
              <h2 className="text-sm font-semibold text-[#323338]">
                My Notifications ({myNotifications.filter((n) => !n.isRead).length} unread)
              </h2>
            </div>
            {myNotifications.some((n) => !n.isRead) && (
              <button
                type="button"
                onClick={() => void markNotificationRead({ all: true })}
                className="inline-flex items-center gap-1 text-xs text-[#0073ea] hover:underline cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>
          {myNotifications.length === 0 ? (
            <p className="text-xs text-[#9699a6]">No notifications yet.</p>
          ) : (
            <div className="divide-y divide-[#e6e9ef] max-h-56 overflow-y-auto">
              {myNotifications.slice(0, 12).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => void markNotificationRead({ id: n.id })}
                  className={`w-full text-left py-2.5 text-xs ${
                    n.isRead ? "opacity-75" : "font-medium"
                  }`}
                >
                  <div className="text-[#323338]">{n.title}</div>
                  <div className="text-[11px] text-[#676879] mt-0.5">
                    {n.body}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#0073ea]" />
            <h2 className="text-sm font-semibold text-[#323338]">
              Personal Activity History
            </h2>
          </div>
          {myActivities.length === 0 ? (
            <p className="text-xs text-[#9699a6]">No activity recorded yet.</p>
          ) : (
            <div className="divide-y divide-[#e6e9ef] max-h-56 overflow-y-auto">
              {myActivities.map((act) => (
                <div
                  key={act.id}
                  className="py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="text-[#323338]">{act.summary}</span>
                  <span className="text-[11px] text-[#9699a6] shrink-0">
                    {formatRelativeTimestamp(act.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Employee Self-Created Task Modal */}
      <Modal
        open={addTaskOpen}
        onClose={() => setAddTaskOpen(false)}
        title="Add Task to My Work"
        description="Self-created tasks are automatically assigned to you and synced to Admin All Tasks."
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newTitle.trim()) return;
            setCreatingTask(true);
            const ok = await createEmployeeTask({
              boardId: newBoardId || undefined,
              title: newTitle.trim(),
              description: newDescription.trim(),
              priority: newPriority,
              dueDate: newDueDate || null,
              file: newFile,
            });
            setCreatingTask(false);
            if (ok) {
              setNewTitle("");
              setNewDescription("");
              setNewDueDate("");
              setNewFile(null);
              setAddTaskOpen(false);
            }
          }}
          className="space-y-3.5"
        >
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Task Title
            </label>
            <Input
              autoFocus
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Finalize Q1 partner onboarding brief"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Deliverables and notes..."
              className="w-full rounded-[4px] border border-[#c3c6d4] p-2 text-xs text-[#323338] focus:border-[#0073ea] focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#323338] mb-1">
                Priority
              </label>
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
                className="h-8 w-full rounded-[4px] border border-[#c3c6d4] px-2 text-xs"
              >
                {TASK_PRIORITIES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#323338] mb-1">
                Due Date
              </label>
              <Input
                type="date"
                value={newDueDate}
                onChange={(e) => setNewDueDate(e.target.value)}
              />
            </div>
          </div>
          {state.boards.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-[#323338] mb-1">
                Board
              </label>
              <select
                value={newBoardId || state.boards[0]?.id || ""}
                onChange={(e) => setNewBoardId(e.target.value)}
                className="h-8 w-full rounded-[4px] border border-[#c3c6d4] px-2 text-xs"
              >
                {state.boards.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Optional Attachment
            </label>
            <input
              type="file"
              onChange={(e) => setNewFile(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-[#676879]"
            />
          </div>
          <div className="rounded bg-[#eef5ff] px-3 py-2 text-[11px] text-[#0060b9] flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            Assigned automatically to {currentUser?.fullName ?? "you"}.
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={() => setAddTaskOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={creatingTask}>
              {creatingTask ? "Creating..." : "Create Task"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Permitted Profile Details Modal */}
      <Modal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        title="My Employee Profile"
        description="Update permitted display details. Role and email changes require an administrator."
        maxWidthClass="max-w-sm"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSavingProfile(true);
            const ok = await updateSelfProfile({
              fullName: profileName.trim(),
              designation: profileDesignation.trim(),
            });
            setSavingProfile(false);
            if (ok) setProfileOpen(false);
          }}
          className="space-y-3"
        >
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Full Name
            </label>
            <Input
              required
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Designation
            </label>
            <Input
              required
              value={profileDesignation}
              onChange={(e) => setProfileDesignation(e.target.value)}
            />
          </div>
          <div className="rounded bg-[#f8f9fc] border border-[#e6e9ef] p-2.5 text-[11px] text-[#676879] space-y-0.5">
            <div>Email: {currentUser?.email}</div>
            <div>Role: {currentUser?.role.toUpperCase()}</div>
            <div>Department: {currentUser?.department}</div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={() => setProfileOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={savingProfile}>
              {savingProfile ? "Saving..." : "Save Details"}
            </Button>
          </div>
        </form>
      </Modal>

      <TaskDetailDrawer
        task={selectedTask}
        onClose={() => setSelectedTaskId(null)}
      />
    </div>
  );
}
