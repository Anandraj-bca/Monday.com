"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InviteMemberModal } from "@/components/team/InviteMemberModal";
import { TaskDetailDrawer } from "@/components/tasks/TaskDetailDrawer";
import { STATUS_MAP, TASK_STATUSES } from "@/config/statuses";
import { formatRelativeTimestamp, formatShortDate } from "@/lib/utils/dates";
import type { DailyCheckinStatus, TaskStatus } from "@/types/domain";

const CHECKIN_BADGE: Record<
  DailyCheckinStatus | "missing",
  { label: string; cls: string }
> = {
  working: {
    label: "Working",
    cls: "bg-[#00c875]/15 text-[#037f4c]",
  },
  no_work: {
    label: "No Work Assigned",
    cls: "bg-amber-100 text-amber-800",
  },
  blocked: {
    label: "Blocked",
    cls: "bg-red-100 text-red-700",
  },
  on_leave: {
    label: "On Approved Leave",
    cls: "bg-[#eef5ff] text-[#0073ea]",
  },
  missing: {
    label: "Pending Check-In",
    cls: "bg-[#f5f6f8] text-[#676879]",
  },
};

export default function AdminDashboardPage() {
  const {
    state,
    currentUser,
    updateTask,
    deleteTask,
    reviewTaskApproval,
    manageLeaveRecord,
    checkMissingCheckins,
  } = useWorkspaceStore();

  const [inviteOpen, setInviteOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [leaveEmployeeId, setLeaveEmployeeId] = useState("");
  const [leaveDate, setLeaveDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [leaveReason, setLeaveReason] = useState("");
  const [runningAudit, setRunningAudit] = useState(false);

  const today = new Date().toISOString().slice(0, 10);

  const stats = useMemo(() => {
    const tasks = state?.tasks ?? [];
    const profiles = state?.profiles ?? [];
    const activeEmployees = profiles.filter(
      (p) => p.accountStatus === "active" && p.isActive,
    );
    const activeAdmins = activeEmployees.filter((p) => p.role === "admin").length;
    const maxAdmins = state?.settings.maxActiveAdmins ?? 5;
    const pendingApprovals = tasks.filter(
      (t) => t.status === "done" && t.approvalStatus === "pending_review",
    );
    const blockedCount = tasks.filter((t) => t.status === "stuck").length;
    const inProgressCount = tasks.filter(
      (t) => t.status === "working_on_it",
    ).length;

    const todayCheckins = new Map(
      (state?.checkins ?? [])
        .filter((c) => c.checkinDate === today)
        .map((c) => [c.employeeId, c]),
    );
    const approvedLeaves = new Map(
      (state?.leaveRecords ?? [])
        .filter((l) => l.leaveDate === today && l.status === "approved")
        .map((l) => [l.employeeId, l]),
    );

    return {
      totalTasks: tasks.length,
      inProgressCount,
      blockedCount,
      pendingApprovals,
      activeEmployees,
      activeAdmins,
      maxAdmins,
      todayCheckins,
      approvedLeaves,
    };
  }, [state, today]);

  if (!state) return null;

  if (
    currentUser?.role !== "admin" &&
    currentUser?.role !== "super_admin"
  ) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 bg-white">
        <div className="max-w-md text-center space-y-3 rounded-2xl border border-[#e6e9ef] p-7">
          <ShieldAlert className="h-9 w-9 text-[#df2f4a] mx-auto" />
          <h1 className="text-lg font-bold text-[#323338]">Access Denied</h1>
          <p className="text-xs text-[#676879]">
            This Admin Control Panel is restricted to authorized Vimi Magic administrators.
          </p>
          <Link
            href="/my-work"
            className="inline-flex items-center justify-center rounded-lg bg-[#0073ea] px-4 py-2 text-xs font-semibold text-white"
          >
            Go to My Work
          </Link>
        </div>
      </div>
    );
  }

  const profileMap = new Map(state.profiles.map((p) => [p.id, p]));
  const boardMap = new Map(state.boards.map((b) => [b.id, b]));
  const selectedTask =
    state.tasks.find((t) => t.id === selectedTaskId) ?? null;

  return (
    <div className="flex-1 overflow-y-auto bg-[#fafbfc] p-5 sm:p-7 pb-20 space-y-6">
      {/* Admin Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[10px] border border-[#d0d4e4] bg-white px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#eef5ff] flex items-center justify-center text-[#0073ea]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0073ea]">
              Vimi Magic · Admin Control Panel
            </div>
            <h1 className="text-xl font-semibold text-[#323338]">
              Organization Operations & Approvals
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#eef5ff] px-3 py-1 text-xs font-semibold text-[#0073ea]">
            Active Admins: {stats.activeAdmins} / {stats.maxAdmins}
          </span>
          <Link href="/admin/employees">
            <Button variant="outline">
              <Users className="h-3.5 w-3.5" />
              Directory ({state.profiles.length})
            </Button>
          </Link>
          <Button variant="primary" onClick={() => setInviteOpen(true)}>
            <UserPlus className="h-3.5 w-3.5" />
            Invite Employee
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-4">
          <div className="text-xs font-medium text-[#676879]">All Org Tasks</div>
          <div className="mt-1.5 text-2xl font-bold text-[#323338]">
            {stats.totalTasks}
          </div>
          <div className="mt-1 text-[11px] text-[#676879]">
            {state.boards.length} workspace boards
          </div>
        </div>

        <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-4">
          <div className="text-xs font-medium text-[#676879]">In Progress</div>
          <div className="mt-1.5 text-2xl font-bold text-[#fdab3d]">
            {stats.inProgressCount}
          </div>
          <div className="mt-1 text-[11px] text-[#676879]">
            Active execution across teams
          </div>
        </div>

        <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-4">
          <div className="text-xs font-medium text-[#676879]">
            Pending Completion Review
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#0073ea]">
            {stats.pendingApprovals.length}
          </div>
          <div className="mt-1 text-[11px] text-[#676879]">
            Marked Done awaiting verification
          </div>
        </div>

        <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-4">
          <div className="text-xs font-medium text-[#676879]">Stuck Tasks</div>
          <div className="mt-1.5 text-2xl font-bold text-[#df2f4a]">
            {stats.blockedCount}
          </div>
          <div className="mt-1 text-[11px] text-[#676879]">
            Requires admin unblock or follow-up
          </div>
        </div>
      </div>

      {/* Pending Verification Queue */}
      <div className="rounded-[10px] border border-[#d0d4e4] bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#e6e9ef] px-5 py-3">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-[#0073ea]" />
            <h2 className="text-sm font-semibold text-[#323338]">
              Task Completion & Admin Verification Queue (
              {stats.pendingApprovals.length})
            </h2>
          </div>
        </div>
        {stats.pendingApprovals.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#9699a6]">
            No employee-completed tasks are waiting for confirmation right now.
          </div>
        ) : (
          <div className="divide-y divide-[#e6e9ef]">
            {stats.pendingApprovals.map((task) => {
              const owner = task.ownerId ? profileMap.get(task.ownerId) : null;
              const board = boardMap.get(task.boardId);
              return (
                <div
                  key={task.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-[#f8f9fc]"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedTaskId(task.id)}
                        className="text-sm font-semibold text-[#323338] hover:text-[#0073ea] cursor-pointer text-left"
                      >
                        {task.title}
                      </button>
                      <span className="rounded bg-amber-100 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800">
                        Pending Review
                      </span>
                    </div>
                    <div className="text-xs text-[#676879]">
                      Completed by <strong>{owner?.fullName ?? "Employee"}</strong> ·{" "}
                      {board?.name ?? "Board"} ·{" "}
                      {task.completedAt
                        ? formatRelativeTimestamp(task.completedAt)
                        : "Recently"}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      value={reviewNotes[task.id] ?? ""}
                      onChange={(e) =>
                        setReviewNotes((prev) => ({
                          ...prev,
                          [task.id]: e.target.value,
                        }))
                      }
                      placeholder="Optional note..."
                      className="h-8 w-48 text-xs"
                    />
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() =>
                        void reviewTaskApproval({
                          taskId: task.id,
                          action: "confirm",
                          note: reviewNotes[task.id] ?? "",
                        })
                      }
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Confirm
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void reviewTaskApproval({
                          taskId: task.id,
                          action: "request_changes",
                          note:
                            reviewNotes[task.id]?.trim() ||
                            "Please address feedback before closing.",
                        })
                      }
                    >
                      Request Changes
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void reviewTaskApproval({
                          taskId: task.id,
                          action: "reopen",
                          note: reviewNotes[task.id] ?? "",
                        })
                      }
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reopen
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Daily Employee Check-Ins & Leave Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 rounded-[10px] border border-[#d0d4e4] bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e6e9ef] px-5 py-3">
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-[#0073ea]" />
              <h2 className="text-sm font-semibold text-[#323338]">
                Daily Employee Work Status ({today})
              </h2>
            </div>
            <Button
              size="sm"
              variant="outline"
              disabled={runningAudit}
              onClick={async () => {
                setRunningAudit(true);
                await checkMissingCheckins();
                setRunningAudit(false);
              }}
            >
              <Clock className="h-3.5 w-3.5" />
              {runningAudit ? "Auditing..." : "Notify Missing Check-Ins"}
            </Button>
          </div>
          <div className="divide-y divide-[#e6e9ef]">
            {stats.activeEmployees.map((emp) => {
              const checkin = stats.todayCheckins.get(emp.id);
              const leave = stats.approvedLeaves.get(emp.id);
              const effectiveStatus: DailyCheckinStatus | "missing" =
                checkin?.status ?? (leave ? "on_leave" : "missing");
              const badge = CHECKIN_BADGE[effectiveStatus];
              const openTaskCount = state.tasks.filter(
                (t) =>
                  t.status !== "done" &&
                  (t.ownerId === emp.id || t.assigneeIds.includes(emp.id)),
              ).length;

              return (
                <div
                  key={emp.id}
                  className="px-5 py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5">
                    <Avatar
                      name={emp.fullName}
                      color={emp.avatarColor}
                      size="sm"
                    />
                    <div>
                      <div className="text-xs font-semibold text-[#323338]">
                        {emp.fullName}{" "}
                        <span className="text-[10.5px] font-normal text-[#676879]">
                          · {emp.department} ({emp.role.toUpperCase()})
                        </span>
                      </div>
                      <div className="text-[11px] text-[#676879]">
                        {checkin?.note ||
                          leave?.reason ||
                          `${openTaskCount} open task(s)`}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Approved Leave Grant Box */}
        <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-5 space-y-3">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-[#0073ea]" />
            <h2 className="text-sm font-semibold text-[#323338]">
              Approved Leave Controls
            </h2>
          </div>
          <p className="text-xs text-[#676879]">
            Employees cannot mark themselves On Leave without an admin-approved leave record.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!leaveEmployeeId) return;
              const ok = await manageLeaveRecord({
                employeeId: leaveEmployeeId,
                leaveDate,
                reason: leaveReason.trim() || "Approved leave",
                status: "approved",
              });
              if (ok) {
                setLeaveReason("");
              }
            }}
            className="space-y-2.5 text-xs"
          >
            <div>
              <label className="block font-medium text-[#323338] mb-1">
                Employee
              </label>
              <select
                required
                value={leaveEmployeeId}
                onChange={(e) => setLeaveEmployeeId(e.target.value)}
                className="h-8 w-full rounded border border-[#c3c6d4] bg-white px-2 text-xs"
              >
                <option value="">Select employee...</option>
                {stats.activeEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#323338] mb-1">
                Leave Date
              </label>
              <Input
                type="date"
                required
                value={leaveDate}
                onChange={(e) => setLeaveDate(e.target.value)}
              />
            </div>
            <div>
              <label className="block font-medium text-[#323338] mb-1">
                Reason
              </label>
              <Input
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                placeholder="Planned PTO / Medical leave"
              />
            </div>
            <Button type="submit" variant="primary" className="w-full">
              Approve Leave Record
            </Button>
          </form>
        </div>
      </div>

      {/* Organization-Wide All Tasks Table */}
      <div className="rounded-[10px] border border-[#d0d4e4] bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#e6e9ef] px-5 py-3">
          <h2 className="text-sm font-semibold text-[#323338]">
            Admin All Tasks ({state.tasks.length})
          </h2>
          <span className="text-xs text-[#676879]">
            Assign, reassign, approve, or delete tasks across all boards
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#f8f9fc] text-[#676879] border-b border-[#e6e9ef]">
              <tr>
                <th className="px-4 py-2.5">Task</th>
                <th className="px-4 py-2.5">Board</th>
                <th className="px-4 py-2.5">Assignee</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Due</th>
                <th className="px-4 py-2.5">Verification</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e6e9ef]">
              {state.tasks.map((task) => {
                const board = boardMap.get(task.boardId);
                return (
                  <tr key={task.id} className="hover:bg-[#f8f9fc]">
                    <td className="px-4 py-2.5 font-medium text-[#323338]">
                      <button
                        type="button"
                        onClick={() => setSelectedTaskId(task.id)}
                        className="hover:text-[#0073ea] hover:underline cursor-pointer text-left"
                      >
                        {task.title}
                      </button>
                      {task.isEmployeeCreated && (
                        <span className="ml-1.5 rounded bg-[#eef5ff] px-1.5 py-0.5 text-[10px] font-semibold text-[#0073ea]">
                          Self-Created
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-[#676879]">
                      {board?.name ?? "Board"}
                    </td>
                    <td className="px-4 py-2.5">
                      <select
                        aria-label={`Assign task ${task.title}`}
                        value={task.ownerId ?? ""}
                        onChange={(e) => {
                          const next = e.target.value || null;
                          void updateTask({
                            id: task.id,
                            ownerId: next,
                            assigneeIds: next ? [next] : [],
                          });
                        }}
                        className="h-7 rounded border border-[#c3c6d4] bg-white px-2 text-xs"
                      >
                        <option value="">Unassigned</option>
                        {state.profiles.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.fullName}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-2.5">
                      <select
                        value={task.status}
                        onChange={(e) =>
                          void updateTask({
                            id: task.id,
                            status: e.target.value as TaskStatus,
                          })
                        }
                        className="h-7 rounded px-2 text-xs font-semibold text-white"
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
                    </td>
                    <td className="px-4 py-2.5 text-[#676879]">
                      {formatShortDate(task.dueDate)}
                    </td>
                    <td className="px-4 py-2.5">
                      {task.approvalStatus === "approved" ? (
                        <span className="text-emerald-700 font-semibold">
                          Confirmed
                        </span>
                      ) : task.approvalStatus === "pending_review" ? (
                        <span className="text-amber-700 font-semibold">
                          Pending Review
                        </span>
                      ) : task.approvalStatus === "changes_requested" ? (
                        <span className="text-red-600 font-semibold flex items-center gap-1">
                          <AlertCircle className="h-3 w-3" /> Changes
                        </span>
                      ) : (
                        <span className="text-[#9699a6]">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => void deleteTask(task.id)}
                        className="rounded p-1 text-[#676879] hover:text-[#df2f4a] cursor-pointer"
                        title="Delete task"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Organization Activity Logs */}
      <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#0073ea]" />
          <h2 className="text-sm font-semibold text-[#323338]">
            Audit & Activity Logs
          </h2>
        </div>
        <div className="divide-y divide-[#e6e9ef] max-h-64 overflow-y-auto">
          {state.activities.length === 0 ? (
            <p className="text-xs text-[#9699a6] py-3">No recent activity logged.</p>
          ) : (
            state.activities.slice(0, 25).map((act) => (
              <div
                key={act.id}
                className="py-2 flex items-center justify-between gap-2 text-xs"
              >
                <span className="text-[#323338]">{act.summary}</span>
                <span className="text-[11px] text-[#9699a6] shrink-0">
                  {formatRelativeTimestamp(act.createdAt)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      <InviteMemberModal open={inviteOpen} onClose={() => setInviteOpen(false)} />
      <TaskDetailDrawer
        task={selectedTask}
        onClose={() => setSelectedTaskId(null)}
      />
    </div>
  );
}
