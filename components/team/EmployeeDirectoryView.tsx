"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Ban,
  Copy,
  RefreshCw,
  Shield,
  ShieldAlert,
  UserPlus,
  Users,
} from "lucide-react";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { useToast } from "@/hooks/useToast";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { InviteMemberModal } from "@/components/team/InviteMemberModal";
import { formatShortDate } from "@/lib/utils/dates";
import type { AccountStatus, UserRole } from "@/types/domain";

const ACCOUNT_STATUS_BADGE: Record<AccountStatus, string> = {
  active: "bg-[#00c875]/15 text-[#037f4c]",
  invited: "bg-[#eef5ff] text-[#0073ea]",
  inactive: "bg-[#f5f6f8] text-[#676879]",
  suspended: "bg-red-100 text-red-700",
};

export function EmployeeDirectoryView() {
  const { state, currentUser, updateMember, manageInvitation } =
    useWorkspaceStore();
  const { toast } = useToast();
  const [inviteOpen, setInviteOpen] = useState(false);

  const metrics = useMemo(() => {
    const maxAdmins = state?.settings.maxActiveAdmins ?? 5;
    const profiles = state?.profiles ?? [];
    const activeAdmins = profiles.filter(
      (p) => p.role === "admin" && p.accountStatus === "active" && p.isActive,
    ).length;

    const latestInviteByEmail = new Map<string, string>();
    for (const inv of state?.invitations ?? []) {
      const key = inv.email.toLowerCase();
      if (!latestInviteByEmail.has(key)) {
        latestInviteByEmail.set(key, inv.status);
      }
    }

    const assignedCountByUser = new Map<string, number>();
    for (const task of state?.tasks ?? []) {
      const ids = new Set<string>([
        ...(task.ownerId ? [task.ownerId] : []),
        ...task.assigneeIds,
      ]);
      for (const uid of ids) {
        assignedCountByUser.set(uid, (assignedCountByUser.get(uid) ?? 0) + 1);
      }
    }

    return {
      maxAdmins,
      activeAdmins,
      adminSlotsFull: activeAdmins >= maxAdmins,
      latestInviteByEmail,
      assignedCountByUser,
    };
  }, [state]);

  if (!state) return null;

  if (currentUser?.role !== "admin") {
    return (
      <div className="flex-1 flex items-center justify-center p-8 bg-white">
        <div className="max-w-md text-center space-y-3 rounded-2xl border border-[#e6e9ef] p-7">
          <ShieldAlert className="h-9 w-9 text-[#df2f4a] mx-auto" />
          <h1 className="text-lg font-bold text-[#323338]">
            Administrator Access Required
          </h1>
          <p className="text-xs text-[#676879]">
            Employee directory, role administration, and invitations are accessible only to Vimi Magic administrators.
          </p>
          <Link
            href="/my-work"
            className="inline-flex items-center justify-center rounded-lg bg-[#0073ea] px-4 py-2 text-xs font-semibold text-white"
          >
            Return to My Work
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-white p-5 sm:p-7 pb-20 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e6e9ef] pb-4">
        <div className="flex items-center gap-2.5">
          <Users className="h-5 w-5 text-[#0073ea]" />
          <div>
            <h1 className="text-[20px] font-semibold text-[#323338]">
              Vimi Magic Employee Directory
            </h1>
            <p className="text-xs text-[#676879]">
              Strict two-role access control (Admin & Employee) · Active Admins:{" "}
              <strong>
                {metrics.activeAdmins} / {metrics.maxAdmins}
              </strong>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              metrics.adminSlotsFull
                ? "bg-amber-100 text-amber-800"
                : "bg-[#eef5ff] text-[#0073ea]"
            }`}
          >
            Admin Slots: {metrics.activeAdmins} / {metrics.maxAdmins}
          </span>
          <Button variant="primary" onClick={() => setInviteOpen(true)}>
            <UserPlus className="h-3.5 w-3.5" />
            Invite Employee
          </Button>
        </div>
      </div>

      {/* Employee Directory Table */}
      <div className="overflow-x-auto rounded-[8px] border border-[#d0d4e4]">
        <table className="w-full text-left text-[13px] border-collapse">
          <thead className="bg-[#f8f9fc] text-xs font-semibold text-[#676879] border-b border-[#e6e9ef]">
            <tr>
              <th className="px-4 py-2.5">Employee</th>
              <th className="px-4 py-2.5">Department / Designation</th>
              <th className="px-4 py-2.5">Role</th>
              <th className="px-4 py-2.5">Account Status</th>
              <th className="px-4 py-2.5">Invitation</th>
              <th className="px-4 py-2.5">Joined</th>
              <th className="px-4 py-2.5 text-right">Assigned Tasks</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e6e9ef]">
            {state.profiles.map((member) => {
              const isSelf = member.id === currentUser.id;
              const isAlreadyActiveAdmin =
                member.role === "admin" && member.accountStatus === "active";
              const inviteStatus =
                metrics.latestInviteByEmail.get(member.email.toLowerCase()) ??
                "accepted";
              const taskCount = metrics.assignedCountByUser.get(member.id) ?? 0;

              return (
                <tr key={member.id} className="hover:bg-[#f5f6f8]">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar
                        name={member.fullName}
                        color={member.avatarColor}
                        size="md"
                      />
                      <div>
                        <div className="font-semibold text-[#323338]">
                          {member.fullName}{" "}
                          {isSelf && (
                            <span className="ml-1 text-[10px] font-medium text-[#0073ea]">
                              (You)
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#676879]">{member.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-[#323338] font-medium">
                      {member.department}
                    </div>
                    <div className="text-xs text-[#676879]">{member.designation}</div>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Role for ${member.fullName}`}
                      value={member.role}
                      disabled={isSelf}
                      onChange={(e) =>
                        void updateMember({
                          id: member.id,
                          role: e.target.value as UserRole,
                        })
                      }
                      className="h-7 rounded border border-[#c3c6d4] bg-white px-2 text-xs font-medium text-[#323338] disabled:bg-[#f5f6f8] disabled:opacity-65"
                    >
                      <option value="employee">Employee</option>
                      <option
                        value="admin"
                        disabled={!isAlreadyActiveAdmin && metrics.adminSlotsFull}
                      >
                        Admin
                      </option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Account status for ${member.fullName}`}
                      value={member.accountStatus}
                      disabled={isSelf}
                      onChange={(e) =>
                        void updateMember({
                          id: member.id,
                          accountStatus: e.target.value as AccountStatus,
                        })
                      }
                      className={`h-7 rounded-full border border-transparent px-2.5 text-[11px] font-semibold cursor-pointer disabled:cursor-not-allowed ${
                        ACCOUNT_STATUS_BADGE[member.accountStatus]
                      }`}
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                      <option value="suspended">Suspended</option>
                      <option value="invited">Invited</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-[#f5f6f8] px-2 py-0.5 text-[11px] font-medium capitalize text-[#323338]">
                      {inviteStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#676879]">
                    {formatShortDate(member.joinedAt || member.createdAt)}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-[#323338]">
                    {taskCount}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Role Permissions & Invitation Management */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-[8px] border border-[#d0d4e4] p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#323338]">
            <Shield className="h-4 w-4 text-[#0073ea]" />
            Strict Two-Role Security Model
          </div>
          <div className="space-y-2 text-xs text-[#676879]">
            <div className="rounded bg-[#f8f9fc] p-2.5">
              <strong className="text-[#323338]">Admin (Max {metrics.maxAdmins} active):</strong>{" "}
              Full organization access: manage boards, assign tasks, approve completed work, invite/suspend users, review daily check-ins, and approve leave.
            </div>
            <div className="rounded bg-[#f8f9fc] p-2.5">
              <strong className="text-[#323338]">Employee:</strong>{" "}
              View authorized boards, create self-assigned tasks, update own statuses, submit daily work check-ins, upload attachments, comment, and edit permitted profile details.
            </div>
          </div>
        </div>

        <div className="rounded-[8px] border border-[#d0d4e4] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#323338]">
              Workspace Invitations ({state.invitations.length})
            </h2>
          </div>
          {state.invitations.length === 0 ? (
            <p className="text-xs text-[#9699a6]">No invitations issued yet.</p>
          ) : (
            <div className="divide-y divide-[#e6e9ef] max-h-72 overflow-y-auto">
              {state.invitations.map((inv) => {
                const isPending = inv.status === "pending";
                return (
                  <div
                    key={inv.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-medium text-[#323338]">
                        {inv.fullName} ({inv.email})
                      </div>
                      <div className="text-[#676879]">
                        {inv.role.toUpperCase()} · {inv.department} ·{" "}
                        {inv.designation}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded px-2 py-0.5 text-[10.5px] font-semibold uppercase ${
                          inv.status === "accepted"
                            ? "bg-emerald-50 text-emerald-700"
                            : inv.status === "revoked" || inv.status === "expired"
                              ? "bg-red-50 text-red-700"
                              : "bg-[#eef5ff] text-[#0073ea]"
                        }`}
                      >
                        {inv.status}
                      </span>
                      {isPending && inv.token && (
                        <button
                          type="button"
                          onClick={async () => {
                            const url = `${window.location.origin}/accept-invite?token=${inv.token}`;
                            await navigator.clipboard.writeText(url);
                            toast({
                              title: "Invitation link copied",
                              variant: "success",
                            });
                          }}
                          className="rounded border border-[#d0d4e4] p-1 text-[#676879] hover:text-[#0073ea] cursor-pointer"
                          title="Copy invite link"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {(isPending || inv.status === "expired") && (
                        <button
                          type="button"
                          onClick={() =>
                            void manageInvitation({
                              invitationId: inv.id,
                              action: "resend",
                            })
                          }
                          className="rounded border border-[#d0d4e4] p-1 text-[#676879] hover:text-[#0073ea] cursor-pointer"
                          title="Resend invitation"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {isPending && (
                        <button
                          type="button"
                          onClick={() =>
                            void manageInvitation({
                              invitationId: inv.id,
                              action: "revoke",
                            })
                          }
                          className="rounded border border-[#d0d4e4] p-1 text-[#676879] hover:text-[#df2f4a] cursor-pointer"
                          title="Revoke invitation"
                        >
                          <Ban className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <InviteMemberModal open={inviteOpen} onClose={() => setInviteOpen(false)} />
    </div>
  );
}
