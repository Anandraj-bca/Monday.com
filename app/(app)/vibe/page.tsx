"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  CheckCircle2,
  HeartPulse,
  Mic,
  Sparkles,
} from "lucide-react";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatRelativeTimestamp } from "@/lib/utils/dates";
import type { DailyCheckinStatus } from "@/types/domain";

const PULSE_META: Record<
  DailyCheckinStatus | "missing",
  { label: string; badge: string }
> = {
  working: {
    label: "Working",
    badge: "bg-[#00c875]/15 text-[#037f4c]",
  },
  no_work: {
    label: "Open / Needs Work",
    badge: "bg-amber-100 text-amber-800",
  },
  blocked: {
    label: "Blocked",
    badge: "bg-red-100 text-red-700",
  },
  on_leave: {
    label: "On Approved Leave",
    badge: "bg-[#eef5ff] text-[#0073ea]",
  },
  missing: {
    label: "Not Checked In",
    badge: "bg-[#f5f6f8] text-[#676879]",
  },
};

export default function VimiVibePage() {
  const { state, currentUser, submitDailyCheckin, openAiWithPrompt } =
    useWorkspaceStore();
  const [status, setStatus] = useState<DailyCheckinStatus>("working");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const isAdmin =
    currentUser?.role === "admin" || currentUser?.role === "super_admin";

  const hasApprovedLeaveToday = useMemo(
    () =>
      (state?.leaveRecords ?? []).some(
        (l) =>
          l.employeeId === currentUser?.id &&
          l.leaveDate === today &&
          l.status === "approved",
      ),
    [state?.leaveRecords, currentUser?.id, today],
  );

  const summary = useMemo(() => {
    const activeProfiles = (state?.profiles ?? []).filter(
      (p) => p.accountStatus === "active" && p.isActive,
    );
    const checkinByEmp = new Map(
      (state?.checkins ?? [])
        .filter((c) => c.checkinDate === today)
        .map((c) => [c.employeeId, c]),
    );
    const leaveByEmp = new Map(
      (state?.leaveRecords ?? [])
        .filter((l) => l.leaveDate === today && l.status === "approved")
        .map((l) => [l.employeeId, l]),
    );

    const rows = activeProfiles.map((p) => {
      const checkin = checkinByEmp.get(p.id);
      const leave = leaveByEmp.get(p.id);
      const pulseStatus: DailyCheckinStatus | "missing" =
        checkin?.status ?? (leave ? "on_leave" : "missing");
      const openTasks = (state?.tasks ?? []).filter(
        (t) =>
          t.status !== "done" &&
          (t.ownerId === p.id || t.assigneeIds.includes(p.id)),
      ).length;
      return { profile: p, checkin, leave, pulseStatus, openTasks };
    });

    const visibleRows = isAdmin
      ? rows
      : rows.filter((r) => r.profile.id === currentUser?.id);

    return {
      rows: visibleRows,
      working: rows.filter((r) => r.pulseStatus === "working").length,
      noWork: rows.filter((r) => r.pulseStatus === "no_work").length,
      blocked: rows.filter((r) => r.pulseStatus === "blocked").length,
      onLeave: rows.filter((r) => r.pulseStatus === "on_leave").length,
    };
  }, [state, today, isAdmin, currentUser?.id]);

  if (!state) return null;

  const myCheckin = (state.checkins ?? []).find(
    (c) => c.employeeId === currentUser?.id && c.checkinDate === today,
  );

  return (
    <div className="flex-1 overflow-y-auto bg-[#fafbfc] p-5 sm:p-7 pb-20 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#d0d4e4] bg-white px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#eef5ff] flex items-center justify-center text-[#0073ea]">
            <HeartPulse className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0073ea]">
              Vimi Magic · Team Pulse
            </div>
            <h1 className="text-xl font-semibold text-[#323338]">Vimi Vibe</h1>
            <p className="text-xs text-[#676879]">
              Daily team pulse, workload availability, and quick status check-ins ({today}).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() =>
              openAiWithPrompt(
                "Give me a concise team workload and blocker insight summary for today.",
              )
            }
          >
            <Sparkles className="h-3.5 w-3.5 text-[#0073ea]" />
            Pulse Insights
          </Button>
          <Link href="/meetings">
            <Button variant="primary">
              <Mic className="h-3.5 w-3.5" />
              Meeting Intelligence
            </Button>
          </Link>
        </div>
      </div>

      {/* Pulse KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-4">
          <div className="text-xs text-[#676879]">Working</div>
          <div className="mt-1 text-2xl font-bold text-[#00c875]">{summary.working}</div>
        </div>
        <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-4">
          <div className="text-xs text-[#676879]">Needs Work</div>
          <div className="mt-1 text-2xl font-bold text-[#fdab3d]">{summary.noWork}</div>
        </div>
        <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-4">
          <div className="text-xs text-[#676879]">Blocked</div>
          <div className="mt-1 text-2xl font-bold text-[#df2f4a]">{summary.blocked}</div>
        </div>
        <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-4">
          <div className="text-xs text-[#676879]">On Approved Leave</div>
          <div className="mt-1 text-2xl font-bold text-[#0073ea]">{summary.onLeave}</div>
        </div>
      </div>

      {/* Quick Update Your Vibe / Daily Status */}
      <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#323338]">Share Today&apos;s Vibe</h2>
          {myCheckin && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#00c875]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#037f4c]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Current: {PULSE_META[myCheckin.status].label}
            </span>
          )}
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSaving(true);
            await submitDailyCheckin({
              status,
              note: note.trim(),
              checkinDate: today,
            });
            setNote("");
            setSaving(false);
          }}
          className="flex flex-col md:flex-row gap-2.5"
        >
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as DailyCheckinStatus)}
            className="h-9 rounded-[6px] border border-[#c3c6d4] bg-white px-3 text-xs font-medium"
          >
            <option value="working">Working — Focused on tasks</option>
            <option value="no_work">No Work Assigned — Ready for tasks</option>
            <option value="blocked">Blocked — Need help or approval</option>
            <option value="on_leave" disabled={!hasApprovedLeaveToday && !isAdmin}>
              On Approved Leave
            </option>
          </select>
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Share a quick update, focus, or blocker note..."
            className="flex-1 h-9"
          />
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Posting..." : "Update Vibe"}
          </Button>
        </form>
      </div>

      {/* Live Team Pulse Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {summary.rows.map(({ profile, checkin, leave, pulseStatus, openTasks }) => {
          const meta = PULSE_META[pulseStatus];
          return (
            <div
              key={profile.id}
              className="rounded-[10px] border border-[#d0d4e4] bg-white p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar name={profile.fullName} color={profile.avatarColor} size="md" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#323338] truncate">
                      {profile.fullName}
                    </div>
                    <div className="text-[11px] text-[#676879] truncate">
                      {profile.department} · {profile.designation}
                    </div>
                  </div>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold whitespace-nowrap ${meta.badge}`}>
                  {meta.label}
                </span>
              </div>
              <p className="text-xs text-[#4f5260] bg-[#f8f9fc] rounded p-2.5 border border-[#eef1f6] min-h-[42px]">
                {checkin?.note || leave?.reason || `${openTasks} active open task(s)`}
              </p>
            </div>
          );
        })}
      </div>

      {/* Recent Workspace Highlights */}
      <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#323338]">
          <Activity className="h-4 w-4 text-[#0073ea]" />
          Recent Team Highlights
        </div>
        <div className="divide-y divide-[#e6e9ef] max-h-64 overflow-y-auto">
          {state.activities.slice(0, 12).map((act) => (
            <div key={act.id} className="py-2 flex items-center justify-between gap-2 text-xs">
              <span className="text-[#323338]">{act.summary}</span>
              <span className="text-[11px] text-[#9699a6] shrink-0">
                {formatRelativeTimestamp(act.createdAt)}
              </span>
            </div>
          ))}
          {state.activities.length === 0 && (
            <p className="text-xs text-[#9699a6] py-3">No recent activity yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
