"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, Copy, ShieldAlert } from "lucide-react";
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
  const { state, inviteMember } = useWorkspaceStore();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [department, setDepartment] = useState("Operations");
  const [designation, setDesignation] = useState("Employee");
  const [role, setRole] = useState<UserRole>("employee");
  const [submitting, setSubmitting] = useState(false);
  const [createdInviteUrl, setCreatedInviteUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const { activeAdmins, maxAdmins, adminSlotsFull } = useMemo(() => {
    const max = state?.settings.maxActiveAdmins ?? 5;
    const active = (state?.profiles ?? []).filter(
      (p) => p.role === "admin" && p.accountStatus === "active" && p.isActive,
    ).length;
    return {
      activeAdmins: active,
      maxAdmins: max,
      adminSlotsFull: active >= max,
    };
  }, [state?.profiles, state?.settings.maxActiveAdmins]);

  const handleClose = () => {
    setCreatedInviteUrl(null);
    setCopied(false);
    setRole("employee");
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim()) return;
    setSubmitting(true);
    try {
      const res = await inviteMember({
        fullName: fullName.trim(),
        email: email.trim(),
        department: department.trim() || "Operations",
        designation: designation.trim() || "Employee",
        role,
      });
      if (res.ok) {
        setFullName("");
        setEmail("");
        if (res.inviteUrl) {
          setCreatedInviteUrl(res.inviteUrl);
        } else {
          handleClose();
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Invite Vimi Magic Employee"
      description="Only invited employees can activate an account and sign in."
      maxWidthClass="max-w-md"
    >
      {createdInviteUrl ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900 space-y-1">
            <div className="font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Invitation Created & Sent
            </div>
            <p className="text-emerald-800/90">
              You can also copy and share this single-use acceptance link directly with the invited employee:
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Input readOnly value={createdInviteUrl} className="font-mono text-xs" />
            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                await navigator.clipboard.writeText(createdInviteUrl);
                setCopied(true);
              }}
            >
              <Copy className="w-3.5 h-3.5" />
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <div className="flex justify-end">
            <Button type="button" variant="primary" onClick={handleClose}>
              Done
            </Button>
          </div>
        </div>
      ) : (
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
                placeholder="Operations"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#323338] mb-1">
                Designation
              </label>
              <Input
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="Operations Specialist"
              />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-[#323338]">
                Access Role
              </label>
              <span className="text-[11px] font-medium text-[#676879]">
                Active Admins: {activeAdmins} / {maxAdmins}
              </span>
            </div>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="h-8 w-full rounded-[4px] border border-[#c3c6d4] bg-white px-2.5 text-[13px] text-[#323338] focus:border-[#0073ea] focus:outline-none"
            >
              <option value="employee">
                Employee — My Work, assigned boards & daily check-ins
              </option>
              <option value="admin" disabled={adminSlotsFull}>
                Admin — Full system access{" "}
                {adminSlotsFull ? `(Limit reached: ${activeAdmins}/${maxAdmins})` : ""}
              </option>
            </select>
            {adminSlotsFull && (
              <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-amber-700">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                Maximum of {maxAdmins} active administrators reached. Deactivate an existing admin before adding another.
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={handleClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? "Sending..." : "Send Invitation"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
