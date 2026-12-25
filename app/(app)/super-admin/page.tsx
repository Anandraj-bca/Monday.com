"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRightLeft,
  Crown,
  History,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { useToast } from "@/hooks/useToast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InviteMemberModal } from "@/components/team/InviteMemberModal";
import { EmployeeDirectoryView } from "@/components/team/EmployeeDirectoryView";
import { formatRelativeTimestamp } from "@/lib/utils/dates";
import type { RoleChangeAudit } from "@/types/domain";

interface AuditRow {
  id: string;
  actor_email: string;
  target_email: string;
  action: string;
  previous_role: string | null;
  new_role: string | null;
  details: string;
  created_at: string;
}

export default function SuperAdminPanelPage() {
  const { state, currentUser, refreshState } = useWorkspaceStore();
  const { toast } = useToast();

  const [tab, setTab] = useState<"directory" | "governance" | "audit">("directory");
  const [inviteOpen, setInviteOpen] = useState(false);

  // Admin slot limit settings
  const [maxAdminsDraft, setMaxAdminsDraft] = useState<string | null>(null);
  const [savingLimit, setSavingLimit] = useState(false);

  // Ownership transfer
  const [targetOwnerId, setTargetOwnerId] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [transferring, setTransferring] = useState(false);

  // Role-change audit history
  const [roleAudit, setRoleAudit] = useState<RoleChangeAudit[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

  const isSuperAdmin = currentUser?.role === "super_admin";
  const maxAdminsInput =
    maxAdminsDraft ?? String(state?.settings.maxActiveAdmins ?? 5);

  useEffect(() => {
    if (!isSuperAdmin || tab !== "audit") return;
    let cancelled = false;
    fetch("/api/super-admin/audit")
      .then((res) => res.json())
      .then((data: { roleAudit?: AuditRow[] }) => {
        if (cancelled) return;
        setRoleAudit(
          (data.roleAudit ?? []).map((r) => ({
            id: r.id,
            targetProfileId: null,
            targetEmail: r.target_email,
            actorProfileId: null,
            actorEmail: r.actor_email,
            action: r.action,
            previousRole: r.previous_role,
            newRole: r.new_role,
            previousStatus: null,
            newStatus: null,
            details: r.details,
            createdAt: r.created_at,
          })),
        );
      })
      .catch(() => {
        if (!cancelled) setRoleAudit([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingAudit(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isSuperAdmin, tab]);

  const metrics = useMemo(() => {
    const profiles = state?.profiles ?? [];
    const activeAdmins = profiles.filter(
      (p) => p.role === "admin" && p.accountStatus === "active" && p.isActive,
    ).length;
    const activeEmployees = profiles.filter(
      (p) => p.role === "employee" && p.accountStatus === "active" && p.isActive,
    ).length;
    const pendingInvites = (state?.invitations ?? []).filter(
      (i) => i.status === "pending",
    ).length;
    const maxAdmins = state?.settings.maxActiveAdmins ?? 5;
    const eligibleTransferTargets = profiles.filter(
      (p) =>
        p.id !== currentUser?.id &&
        p.accountStatus === "active" &&
        p.isActive,
    );
    return {
      activeAdmins,
      activeEmployees,
      pendingInvites,
      maxAdmins,
      eligibleTransferTargets,
    };
  }, [state, currentUser?.id]);

  if (!state) return null;

  if (!isSuperAdmin) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 bg-white">
        <div className="max-w-md text-center space-y-3 rounded-2xl border border-[#e6e9ef] p-7">
          <ShieldAlert className="h-9 w-9 text-[#df2f4a] mx-auto" />
          <h1 className="text-lg font-bold text-[#323338]">
            Super Admin Access Required
          </h1>
          <p className="text-xs text-[#676879]">
            Only the Vimi Magic Super Admin owner can manage Admin slots, ownership transfer, and governance audit logs.
          </p>
          <Link
            href={currentUser?.role === "admin" ? "/admin" : "/my-work"}
            className="inline-flex items-center justify-center rounded-lg bg-[#0073ea] px-4 py-2 text-xs font-semibold text-white"
          >
            Return to Workspace
          </Link>
        </div>
      </div>
    );
  }

  const handleSaveLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(maxAdminsInput, 10);
    if (Number.isNaN(parsed) || parsed < 1 || parsed > 50) {
      toast({
        title: "Invalid limit",
        description: "Enter a number between 1 and 50.",
        variant: "error",
      });
      return;
    }
    setSavingLimit(true);
    try {
      const res = await fetch("/api/super-admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maxActiveAdmins: parsed }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast({
          title: "Update failed",
          description: data.error,
          variant: "error",
        });
        return;
      }
      await refreshState();
      toast({
        title: `Active Admin cap updated to ${parsed}`,
        variant: "success",
      });
    } finally {
      setSavingLimit(false);
    }
  };

  const handleTransferOwnership = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetOwnerId || confirmText !== "TRANSFER OWNERSHIP") {
      toast({
        title: "Confirmation required",
        description: 'Select an active user and type "TRANSFER OWNERSHIP".',
        variant: "error",
      });
      return;
    }
    setTransferring(true);
    try {
      const res = await fetch("/api/super-admin/transfer-ownership", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId: targetOwnerId,
          confirmationText: confirmText,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        redirectTo?: string;
      };
      if (!res.ok) {
        toast({
          title: "Ownership transfer rejected",
          description: data.error,
          variant: "error",
        });
        return;
      }
      toast({
        title: "Ownership transferred cleanly",
        description: "Redirecting to your Admin Dashboard...",
        variant: "success",
      });
      window.location.assign(data.redirectTo || "/admin");
    } finally {
      setTransferring(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#fafbfc] flex flex-col">
      {/* Super Admin Hero Header */}
      <div className="bg-white border-b border-[#e6e9ef] px-5 sm:px-7 py-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="h-11 w-11 rounded-xl bg-[#091f3e] flex items-center justify-center text-amber-300 shadow-sm">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0073ea]">
                Vimi Magic · Super Admin Control Panel
              </div>
              <h1 className="text-xl font-bold text-[#323338]">
                User, Access & Ownership Management
              </h1>
              <p className="text-xs text-[#676879]">
                Owner: <strong>{currentUser.email}</strong> (excluded from the{" "}
                {metrics.maxAdmins}-Admin limit)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link href="/admin">
              <Button variant="outline">
                <ShieldCheck className="h-3.5 w-3.5" />
                Operations Dashboard
              </Button>
            </Link>
            <Button variant="primary" onClick={() => setInviteOpen(true)}>
              <UserPlus className="h-3.5 w-3.5" />
              Invite Admin / Employee
            </Button>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-lg border border-[#e6e9ef] bg-[#fafbfc] p-3.5">
            <div className="text-[11px] font-medium text-[#676879]">Super Admin</div>
            <div className="mt-1 text-xl font-bold text-[#091f3e]">1 Owner</div>
          </div>
          <div className="rounded-lg border border-[#e6e9ef] bg-[#fafbfc] p-3.5">
            <div className="text-[11px] font-medium text-[#676879]">
              Active Additional Admins
            </div>
            <div className="mt-1 text-xl font-bold text-[#0073ea]">
              {metrics.activeAdmins} / {metrics.maxAdmins}
            </div>
          </div>
          <div className="rounded-lg border border-[#e6e9ef] bg-[#fafbfc] p-3.5">
            <div className="text-[11px] font-medium text-[#676879]">Active Employees</div>
            <div className="mt-1 text-xl font-bold text-[#037f4c]">
              {metrics.activeEmployees}
            </div>
          </div>
          <div className="rounded-lg border border-[#e6e9ef] bg-[#fafbfc] p-3.5">
            <div className="text-[11px] font-medium text-[#676879]">
              Pending Invitations
            </div>
            <div className="mt-1 text-xl font-bold text-[#fdab3d]">
              {metrics.pendingInvites}
            </div>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="flex items-center gap-1 border-b border-[#e6e9ef] -mb-5">
          {[
            { id: "directory", label: "Users & Invitations", icon: Users },
            { id: "governance", label: "Admin Limit & Ownership", icon: Settings2 },
            { id: "audit", label: "Role-Change Audit Log", icon: History },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  const nextTab = item.id as typeof tab;
                  if (nextTab === "audit") setLoadingAudit(true);
                  setTab(nextTab);
                }}
                className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                  active
                    ? "border-[#0073ea] text-[#0073ea]"
                    : "border-transparent text-[#676879] hover:text-[#323338]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Body */}
      {tab === "directory" && <EmployeeDirectoryView />}

      {tab === "governance" && (
        <div className="p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-2 gap-5 pb-20">
          {/* Max Active Admin Limit */}
          <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-[#0073ea]" />
              <h2 className="text-sm font-semibold text-[#323338]">
                Maximum Additional Admin Limit
              </h2>
            </div>
            <p className="text-xs text-[#676879] leading-relaxed">
              The Super Admin does <strong>not</strong> consume an Admin slot. Inactive and suspended Admins also free up active slots automatically.
            </p>
            <form onSubmit={handleSaveLimit} className="flex items-end gap-3">
              <div className="flex-1">
                <label className="block text-xs font-medium text-[#323338] mb-1">
                  Max Active Admins (1–50)
                </label>
                <Input
                  type="number"
                  min={1}
                  max={50}
                  value={maxAdminsInput}
                  onChange={(e) => setMaxAdminsDraft(e.target.value)}
                />
              </div>
              <Button type="submit" variant="primary" disabled={savingLimit}>
                {savingLimit ? "Saving..." : "Update Limit"}
              </Button>
            </form>
          </div>

          {/* Explicit Ownership Transfer */}
          <div className="rounded-[10px] border border-red-200 bg-white p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="h-4 w-4 text-[#df2f4a]" />
              <h2 className="text-sm font-semibold text-[#323338]">
                Transfer Super Admin Ownership
              </h2>
            </div>
            <p className="text-xs text-[#676879] leading-relaxed">
              Transfers full ownership atomically to another active, verified workspace member. Your account will be safely transitioned to <strong>Admin</strong> with all tasks and audit history preserved.
            </p>
            <form onSubmit={handleTransferOwnership} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-[#323338] mb-1">
                  Select New Owner
                </label>
                <select
                  required
                  value={targetOwnerId}
                  onChange={(e) => setTargetOwnerId(e.target.value)}
                  className="h-9 w-full rounded border border-[#c3c6d4] bg-white px-2.5 text-xs"
                >
                  <option value="">Choose active member...</option>
                  {metrics.eligibleTransferTargets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName} ({p.email}) — {p.role.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#323338] mb-1">
                  Type <code>TRANSFER OWNERSHIP</code> to confirm
                </label>
                <Input
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="TRANSFER OWNERSHIP"
                />
              </div>
              <Button
                type="submit"
                variant="danger"
                disabled={
                  transferring ||
                  !targetOwnerId ||
                  confirmText !== "TRANSFER OWNERSHIP"
                }
              >
                {transferring ? "Transferring..." : "Transfer Ownership"}
              </Button>
            </form>
          </div>
        </div>
      )}

      {tab === "audit" && (
        <div className="p-5 sm:p-7 space-y-5 pb-20">
          <div className="rounded-[10px] border border-[#d0d4e4] bg-white overflow-hidden">
            <div className="flex items-center gap-2 border-b border-[#e6e9ef] bg-[#f8f9fc] px-5 py-3 text-sm font-semibold text-[#323338]">
              <History className="h-4 w-4 text-[#0073ea]" />
              Role-Change & Access Audit History
            </div>
            {loadingAudit ? (
              <div className="p-6 text-center text-xs text-[#676879]">
                Loading audit records...
              </div>
            ) : roleAudit.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#9699a6]">
                No dedicated role-change audit entries yet.
              </div>
            ) : (
              <div className="divide-y divide-[#e6e9ef]">
                {roleAudit.map((entry) => (
                  <div
                    key={entry.id}
                    className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-medium text-[#323338]">
                        {entry.details}
                      </div>
                      <div className="text-[11px] text-[#676879]">
                        Action: <code>{entry.action}</code> · Actor:{" "}
                        {entry.actorEmail} · Target: {entry.targetEmail}
                      </div>
                    </div>
                    <span className="text-[11px] text-[#9699a6]">
                      {formatRelativeTimestamp(entry.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#323338]">
              <Activity className="h-4 w-4 text-[#0073ea]" />
              All Organization Activity ({state.activities.length})
            </div>
            <div className="divide-y divide-[#e6e9ef] max-h-72 overflow-y-auto">
              {state.activities.map((act) => (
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
          </div>
        </div>
      )}

      <InviteMemberModal open={inviteOpen} onClose={() => setInviteOpen(false)} />
    </div>
  );
}
