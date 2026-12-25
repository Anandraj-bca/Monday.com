"use client";

import React, { useState } from "react";
import { Shield, UserPlus, Users } from "lucide-react";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { InviteMemberModal } from "@/components/team/InviteMemberModal";
import type { UserRole } from "@/types/domain";

export default function TeamPage() {
  const { state, currentUser, updateMember } = useWorkspaceStore();
  const [inviteOpen, setInviteOpen] = useState(false);

  if (!state) return null;

  const isAdminOrManager =
    currentUser?.role === "admin" || currentUser?.role === "manager";

  return (
    <div className="flex-1 overflow-y-auto bg-white p-5 sm:p-7 pb-20 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e6e9ef] pb-4">
        <div className="flex items-center gap-2.5">
          <Users className="h-5 w-5 text-[#0073ea]" />
          <div>
            <h1 className="text-[20px] font-semibold text-[#323338]">
              Team Members
            </h1>
            <p className="text-xs text-[#676879]">
              Manage Vimi Magic employees, departments, and role-based permissions.
            </p>
          </div>
        </div>
        <Button variant="primary" onClick={() => setInviteOpen(true)}>
          <UserPlus className="h-3.5 w-3.5" />
          Invite Team Member
        </Button>
      </div>

      {/* Team Directory Table */}
      <div className="overflow-x-auto rounded-[8px] border border-[#d0d4e4]">
        <table className="w-full text-left text-[13px] border-collapse">
          <thead className="bg-[#f8f9fc] text-xs font-semibold text-[#676879] border-b border-[#e6e9ef]">
            <tr>
              <th className="px-4 py-2.5">Employee</th>
              <th className="px-4 py-2.5">Department</th>
              <th className="px-4 py-2.5">Designation</th>
              <th className="px-4 py-2.5">Role</th>
              <th className="px-4 py-2.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e6e9ef]">
            {state.profiles.map((member) => (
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
                        {member.fullName}
                      </div>
                      <div className="text-xs text-[#676879]">{member.email}</div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 text-[#323338]">{member.department}</td>
                <td className="px-4 py-3 text-[#676879]">
                  {member.designation}
                </td>
                <td className="px-4 py-3">
                  <select
                    disabled={!isAdminOrManager}
                    value={member.role}
                    onChange={(e) =>
                      void updateMember({
                        id: member.id,
                        role: e.target.value as UserRole,
                      })
                    }
                    className="h-7 rounded border border-[#c3c6d4] bg-white px-2 text-xs font-medium text-[#323338] disabled:opacity-60"
                  >
                    <option value="admin">Admin</option>
                    <option value="manager">Manager</option>
                    <option value="member">Team Member</option>
                  </select>
                </td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    disabled={!isAdminOrManager}
                    onClick={() =>
                      void updateMember({
                        id: member.id,
                        isActive: !member.isActive,
                      })
                    }
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer disabled:cursor-not-allowed ${
                      member.isActive
                        ? "bg-[#00c875]/15 text-[#037f4c]"
                        : "bg-[#f5f6f8] text-[#676879]"
                    }`}
                  >
                    {member.isActive ? "Active" : "Inactive"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Role Permissions & Pending Invitations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-[8px] border border-[#d0d4e4] p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#323338]">
            <Shield className="h-4 w-4 text-[#0073ea]" />
            Role Permissions Matrix
          </div>
          <div className="space-y-2 text-xs text-[#676879]">
            <div className="rounded bg-[#f8f9fc] p-2.5">
              <strong className="text-[#323338]">Admin:</strong> Full system
              access across all boards, team roles, invitations, and settings.
            </div>
            <div className="rounded bg-[#f8f9fc] p-2.5">
              <strong className="text-[#323338]">Manager:</strong> Create and
              manage assigned boards, groups, automations, and team tasks.
            </div>
            <div className="rounded bg-[#f8f9fc] p-2.5">
              <strong className="text-[#323338]">Team Member:</strong> View
              assigned boards and update permitted tasks, files, and comments.
            </div>
          </div>
        </div>

        <div className="rounded-[8px] border border-[#d0d4e4] p-4 space-y-2.5">
          <h2 className="text-sm font-semibold text-[#323338]">
            Pending Invitations ({state.invitations.length})
          </h2>
          {state.invitations.length === 0 ? (
            <p className="text-xs text-[#9699a6]">No pending invitations.</p>
          ) : (
            <div className="divide-y divide-[#e6e9ef]">
              {state.invitations.map((inv) => (
                <div
                  key={inv.id}
                  className="py-2 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-medium text-[#323338]">
                      {inv.fullName} ({inv.email})
                    </div>
                    <div className="text-[#676879]">
                      {inv.designation} · {inv.department}
                    </div>
                  </div>
                  <span className="rounded bg-[#eef5ff] px-2 py-0.5 text-[10.5px] font-semibold uppercase text-[#0073ea]">
                    {inv.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <InviteMemberModal open={inviteOpen} onClose={() => setInviteOpen(false)} />
    </div>
  );
}
