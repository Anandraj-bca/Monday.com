"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Ban,
  Copy,
  Crown,
  Eye,
  Mail,
  Pencil,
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
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { InviteMemberModal } from "@/components/team/InviteMemberModal";
import { formatShortDate } from "@/lib/utils/dates";
import type {
  AccountStatus,
  EmployeeProfile,
  TeamInvitation,
  UserRole,
} from "@/types/domain";

const ACCOUNT_STATUS_BADGE: Record<AccountStatus, string> = {
  active: "bg-[#00c875]/15 text-[#037f4c]",
  invited: "bg-[#eef5ff] text-[#0073ea]",
  inactive: "bg-[#f5f6f8] text-[#676879]",
  suspended: "bg-red-100 text-red-700",
};

const ROLE_BADGE: Record<UserRole, string> = {
  super_admin: "bg-[#091f3e] text-white",
  admin: "bg-[#eef5ff] text-[#0060b9]",
  employee: "bg-[#f5f6f8] text-[#323338]",
};

export function EmployeeDirectoryView() {
  const { state, currentUser, updateMember, manageInvitation } =
    useWorkspaceStore();
  const { toast } = useToast();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [detailsInvite, setDetailsInvite] = useState<TeamInvitation | null>(null);
  const [editingMember, setEditingMember] = useState<EmployeeProfile | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editDepartment, setEditDepartment] = useState("");
  const [editDesignation, setEditDesignation] = useState("");
  const [editRole, setEditRole] = useState<"admin" | "employee">("employee");
  const [editStatus, setEditStatus] = useState<AccountStatus>("active");
  const [savingEdit, setSavingEdit] = useState(false);
  const [nowMs] = useState(() => Date.now());

  const openEditModal = (member: EmployeeProfile) => {
    setEditingMember(member);
    setEditFullName(member.fullName);
    setEditEmail(member.email);
    setEditDepartment(member.department);
    setEditDesignation(member.designation);
    setEditRole(member.role === "admin" ? "admin" : "employee");
    setEditStatus(member.accountStatus);
  };

  const isSuperAdmin = currentUser?.role === "super_admin";
  const isAdmin = isSuperAdmin || currentUser?.role === "admin";

  const metrics = useMemo(() => {
    const maxAdmins = state?.settings.maxActiveAdmins ?? 5;
    const profiles = state?.profiles ?? [];
    // Super Admin does NOT count toward the 5-admin cap
    const activeAdmins = profiles.filter(
      (p) => p.role === "admin" && p.accountStatus === "active" && p.isActive,
    ).length;

    const profileById = new Map(profiles.map((p) => [p.id, p]));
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
      profileById,
      latestInviteByEmail,
      assignedCountByUser,
    };
  }, [state]);

  const copyTextSafe = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
  };

  if (!state) return null;

  if (!isAdmin) {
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
              Vimi Magic Employee Directory & Invitations
            </h1>
            <p className="text-xs text-[#676879]">
              Three-tier access control (Super Admin · Admin · Employee) · Additional Admins:{" "}
              <strong>
                {metrics.activeAdmins} / {metrics.maxAdmins}
              </strong>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isSuperAdmin && (
            <Link href="/super-admin">
              <Button variant="outline">
                <Crown className="h-3.5 w-3.5 text-amber-600" />
                Super Admin Panel
              </Button>
            </Link>
          )}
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
            Invite Member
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
              <th className="px-4 py-2.5">Joined / Activated</th>
              <th className="px-4 py-2.5 text-right">Assigned Tasks</th>
              {isSuperAdmin && <th className="px-4 py-2.5 text-right">Edit</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e6e9ef]">
            {state.profiles.map((member) => {
              const isSelf = member.id === currentUser.id;
              const isMemberSuperAdmin = member.role === "super_admin";
              const isMemberAdmin = member.role === "admin";
              const isAlreadyActiveAdmin =
                member.role === "admin" && member.accountStatus === "active";
              const canEditRole =
                !isSelf && !isMemberSuperAdmin && isSuperAdmin;
              const canEditStatus =
                !isSelf &&
                !isMemberSuperAdmin &&
                (isSuperAdmin || !isMemberAdmin);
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
                        <div className="font-semibold text-[#323338] flex items-center gap-1.5">
                          <span>{member.fullName}</span>
                          {isSelf && (
                            <span className="text-[10px] font-medium text-[#0073ea]">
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
                    {isMemberSuperAdmin ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${ROLE_BADGE.super_admin}`}
                      >
                        <Crown className="h-3 w-3 text-amber-300" />
                        Super Admin
                      </span>
                    ) : canEditRole ? (
                      <select
                        aria-label={`Role for ${member.fullName}`}
                        value={member.role}
                        onChange={(e) =>
                          void updateMember({
                            id: member.id,
                            role: e.target.value as UserRole,
                          })
                        }
                        className="h-7 rounded border border-[#c3c6d4] bg-white px-2 text-xs font-medium text-[#323338]"
                      >
                        <option value="employee">Employee</option>
                        <option
                          value="admin"
                          disabled={!isAlreadyActiveAdmin && metrics.adminSlotsFull}
                        >
                          Admin
                        </option>
                      </select>
                    ) : (
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${ROLE_BADGE[member.role]}`}
                      >
                        {member.role}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Account status for ${member.fullName}`}
                      value={member.accountStatus}
                      disabled={!canEditStatus}
                      onChange={(e) =>
                        void updateMember({
                          id: member.id,
                          accountStatus: e.target.value as AccountStatus,
                        })
                      }
                      className={`h-7 rounded-full border border-transparent px-2.5 text-[11px] font-semibold cursor-pointer disabled:cursor-not-allowed disabled:opacity-75 ${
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
                  {isSuperAdmin && (
                    <td className="px-4 py-3 text-right">
                      {!isMemberSuperAdmin ? (
                        <button
                          type="button"
                          onClick={() => openEditModal(member)}
                          className="inline-flex items-center gap-1 rounded border border-[#d0d4e4] bg-white px-2.5 py-1 text-xs font-medium text-[#323338] hover:border-[#0073ea] hover:text-[#0073ea] cursor-pointer"
                          title={`Edit ${member.fullName}`}
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                      ) : (
                        <span className="text-[11px] text-[#9699a6]">Owner</span>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Full Invitation Management Table */}
      <div className="rounded-[8px] border border-[#d0d4e4] overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#e6e9ef] bg-[#f8f9fc] px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#323338]">
            <Mail className="h-4 w-4 text-[#0073ea]" />
            Invitation Management ({state.invitations.length})
          </div>
          <span className="text-[11px] text-[#676879]">
            Resend, revoke, or copy single-use activation links
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-white text-[#676879] border-b border-[#e6e9ef]">
              <tr>
                <th className="px-4 py-2.5">Employee Name</th>
                <th className="px-4 py-2.5">Email Address</th>
                <th className="px-4 py-2.5">Assigned Role</th>
                <th className="px-4 py-2.5">Invited By</th>
                <th className="px-4 py-2.5">Invitation Date</th>
                <th className="px-4 py-2.5">Expiry Date</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e6e9ef]">
              {state.invitations.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-6 text-center text-xs text-[#9699a6]"
                  >
                    No invitations issued yet.
                  </td>
                </tr>
              ) : (
                state.invitations.map((inv) => {
                  const inviter = metrics.profileById.get(inv.invitedBy);
                  const isExpired =
                    inv.status === "expired" ||
                    (inv.status === "pending" &&
                      new Date(inv.expiresAt).getTime() <= nowMs);
                  const displayStatus = isExpired ? "expired" : inv.status;
                  const canManage = isSuperAdmin || inv.role !== "admin";

                  return (
                    <tr key={inv.id} className="hover:bg-[#f8f9fc]">
                      <td className="px-4 py-2.5 font-medium text-[#323338]">
                        {inv.fullName}
                      </td>
                      <td className="px-4 py-2.5 text-[#676879]">{inv.email}</td>
                      <td className="px-4 py-2.5 uppercase font-semibold text-[#0060b9]">
                        {inv.role}
                      </td>
                      <td className="px-4 py-2.5 text-[#676879]">
                        {inviter?.fullName ?? "Workspace Owner"}
                      </td>
                      <td className="px-4 py-2.5 text-[#676879]">
                        {formatShortDate(inv.createdAt)}
                      </td>
                      <td className="px-4 py-2.5 text-[#676879]">
                        {formatShortDate(inv.expiresAt)}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`rounded px-2 py-0.5 text-[10.5px] font-semibold uppercase ${
                            displayStatus === "accepted"
                              ? "bg-emerald-50 text-emerald-700"
                              : displayStatus === "revoked" ||
                                  displayStatus === "expired"
                                ? "bg-red-50 text-red-700"
                                : "bg-[#eef5ff] text-[#0073ea]"
                          }`}
                        >
                          {displayStatus}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailsInvite(inv)}
                            className="rounded border border-[#d0d4e4] p-1 text-[#676879] hover:text-[#0073ea] cursor-pointer"
                            title="View invitation details"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          {inv.status === "pending" && inv.token && (
                            <button
                              type="button"
                              onClick={async () => {
                                const url = `${window.location.origin}/accept-invite?token=${encodeURIComponent(inv.token)}`;
                                await copyTextSafe(url);
                                toast({
                                  title: "Invitation link copied",
                                  description: "Share the latest active token link.",
                                  variant: "success",
                                });
                              }}
                              className="rounded border border-[#d0d4e4] p-1 text-[#676879] hover:text-[#0073ea] cursor-pointer"
                              title="Copy invitation link"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canManage &&
                            (inv.status === "pending" || isExpired || inv.status === "revoked") && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await manageInvitation({
                                    invitationId: inv.id,
                                    action: "resend",
                                  });
                                  if (res.ok && res.inviteUrl) {
                                    await copyTextSafe(res.inviteUrl);
                                    toast({
                                      title: "Fresh invitation link copied",
                                      description: "Old link was invalidated by resend.",
                                      variant: "info",
                                    });
                                  }
                                }}
                                className="rounded border border-[#d0d4e4] p-1 text-[#676879] hover:text-[#0073ea] cursor-pointer"
                                title="Resend invitation"
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                              </button>
                            )}
                          {canManage && inv.status === "pending" && (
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
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Role Hierarchy Matrix */}
      <div className="rounded-[8px] border border-[#d0d4e4] p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#323338]">
          <Shield className="h-4 w-4 text-[#0073ea]" />
          Three-Tier Role Security Model
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs text-[#676879]">
          <div className="rounded bg-[#091f3e]/5 border border-[#091f3e]/10 p-3">
            <strong className="text-[#091f3e]">Super Admin (Owner):</strong> Full authority over Admins, Employees, max Admin limit, ownership transfer, and all audit logs. Excluded from the 5-admin cap.
          </div>
          <div className="rounded bg-[#eef5ff]/70 border border-[#0073ea]/15 p-3">
            <strong className="text-[#0060b9]">Admin (Max {metrics.maxAdmins} active):</strong> Manage boards, assign tasks, approve completed work, review check-ins, approve leave, and invite Employees.
          </div>
          <div className="rounded bg-[#f8f9fc] border border-[#e6e9ef] p-3">
            <strong className="text-[#323338]">Employee:</strong> View authorized boards, create self-assigned tasks, update own statuses, submit daily check-ins, comment, and attach files.
          </div>
        </div>
      </div>

      <Modal
        open={Boolean(detailsInvite)}
        onClose={() => setDetailsInvite(null)}
        title="Invitation Details"
        maxWidthClass="max-w-md"
      >
        {detailsInvite && (
          <div className="space-y-2 text-xs text-[#323338]">
            <div><strong>Recipient:</strong> {detailsInvite.fullName}</div>
            <div><strong>Email:</strong> {detailsInvite.email}</div>
            <div><strong>Role:</strong> {detailsInvite.role.toUpperCase()}</div>
            <div><strong>Department:</strong> {detailsInvite.department}</div>
            <div><strong>Designation:</strong> {detailsInvite.designation}</div>
            <div><strong>Status:</strong> {detailsInvite.status.toUpperCase()}</div>
            <div><strong>Created:</strong> {formatShortDate(detailsInvite.createdAt)}</div>
            <div><strong>Expires:</strong> {formatShortDate(detailsInvite.expiresAt)}</div>
            {detailsInvite.acceptedAt && (
              <div><strong>Accepted:</strong> {formatShortDate(detailsInvite.acceptedAt)}</div>
            )}
            {detailsInvite.revokedAt && (
              <div><strong>Revoked:</strong> {formatShortDate(detailsInvite.revokedAt)}</div>
            )}
            {detailsInvite.status === "pending" && detailsInvite.token && (
              <div className="pt-2 space-y-1.5">
                <div className="font-semibold text-[#323338]">Active Activation Link</div>
                <div className="flex gap-1.5">
                  <input
                    readOnly
                    value={`https://vimi-workspace.vercel.app/accept-invite?token=${detailsInvite.token}`}
                    className="flex-1 rounded border border-[#d0d4e4] bg-[#f8f9fc] px-2 py-1 text-[11px] font-mono"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await copyTextSafe(
                        `https://vimi-workspace.vercel.app/accept-invite?token=${encodeURIComponent(detailsInvite.token)}`,
                      );
                      toast({ title: "Link copied", variant: "success" });
                    }}
                  >
                    Copy
                  </Button>
                </div>
              </div>
            )}
            <div className="pt-3 flex justify-end">
              <Button variant="outline" onClick={() => setDetailsInvite(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(editingMember)}
        onClose={() => setEditingMember(null)}
        title="Edit Employee Account"
        description="Super Admin can update display name, login email, department, role, and account status. Changes sync to Supabase Auth immediately."
        maxWidthClass="max-w-md"
      >
        {editingMember && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!editFullName.trim() || !editEmail.trim()) return;
              setSavingEdit(true);
              const ok = await updateMember({
                id: editingMember.id,
                fullName: editFullName.trim(),
                email: editEmail.trim(),
                department: editDepartment.trim() || "Operations",
                designation: editDesignation.trim() || "Employee",
                role: editRole,
                accountStatus: editStatus,
              });
              setSavingEdit(false);
              if (ok) setEditingMember(null);
            }}
            className="space-y-3.5"
          >
            <div>
              <label className="block text-xs font-medium text-[#323338] mb-1">
                Full Name
              </label>
              <Input
                required
                value={editFullName}
                onChange={(e) => setEditFullName(e.target.value)}
                placeholder="Employee full name"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#323338] mb-1">
                Email Address (Login Email)
              </label>
              <Input
                required
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                placeholder="name@vimimagic.in"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#323338] mb-1">
                  Department
                </label>
                <Input
                  value={editDepartment}
                  onChange={(e) => setEditDepartment(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#323338] mb-1">
                  Designation
                </label>
                <Input
                  value={editDesignation}
                  onChange={(e) => setEditDesignation(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#323338] mb-1">
                  Role
                </label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as "admin" | "employee")}
                  className="h-8 w-full rounded-[4px] border border-[#c3c6d4] bg-white px-2 text-xs"
                >
                  <option value="employee">Employee</option>
                  <option
                    value="admin"
                    disabled={
                      editingMember.role !== "admin" && metrics.adminSlotsFull
                    }
                  >
                    Admin
                  </option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#323338] mb-1">
                  Account Status
                </label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as AccountStatus)}
                  className="h-8 w-full rounded-[4px] border border-[#c3c6d4] bg-white px-2 text-xs"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="suspended">Suspended</option>
                  <option value="invited">Invited</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingMember(null)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={savingEdit}>
                {savingEdit ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <InviteMemberModal open={inviteOpen} onClose={() => setInviteOpen(false)} />
    </div>
  );
}
