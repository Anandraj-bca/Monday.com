"use client";

import React, { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import type { UserRole } from "@/types/domain";

export function InviteMemberModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { inviteMember } = useWorkspaceStore();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [department, setDepartment] = useState("Operations");
  const [designation, setDesignation] = useState("Team Member");
  const [role, setRole] = useState<UserRole>("member");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim()) return;
    setSubmitting(true);
    try {
      await inviteMember({
        fullName: fullName.trim(),
        email: email.trim(),
        department: department.trim() || "Operations",
        designation: designation.trim() || "Team Member",
        role,
      });
      setFullName("");
      setEmail("");
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Invite Team Member"
      description="Add an employee to Vimi Magic's internal workspace and assign their role."
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="block text-xs font-medium text-[#323338] mb-1">
            Full Name
          </label>
          <Input
            required
            placeholder="e.g. Priya Subramanian"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#323338] mb-1">
            Work Email
          </label>
          <Input
            required
            type="email"
            placeholder="priya@vimimagic.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Department
            </label>
            <Input
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="Brand & Design"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Designation
            </label>
            <Input
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              placeholder="Senior Designer"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#323338] mb-1">
            Access Role
          </label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="h-8 w-full rounded-[4px] border border-[#c3c6d4] bg-white px-2.5 text-[13px] text-[#323338] focus:border-[#0073ea] focus:outline-none"
          >
            <option value="admin">Admin — Full system access</option>
            <option value="manager">Manager — Manage boards & tasks</option>
            <option value="member">Team Member — View & update assigned tasks</option>
          </select>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? "Inviting..." : "Send Invitation"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
