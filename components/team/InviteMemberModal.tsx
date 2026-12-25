"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, Copy, ShieldAlert } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";

type InvitableRole = "admin" | "employee";

export function InviteMemberModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { state, currentUser, inviteMember } = useWorkspaceStore();
  const isSuperAdmin = currentUser?.role === "super_admin";

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [department, setDepartment] = useState("Operations");
  const [designation, setDesignation] = useState("Employee");
  const [role, setRole] = useState<InvitableRole>("employee");
  const [submitting, setSubmitting] = useState(false);
  const [createdInviteUrl, setCreatedInviteUrl] = useState<string | null>(null);
  const [emailWarning, setEmailWarning] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const { activeAdmins, maxAdmins, adminSlotsFull } = useMemo(() => {
    const max = state?.settings.maxActiveAdmins ?? 5;
    // Super Admin does NOT consume one of the 5 Admin slots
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
    setEmailWarning(null);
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
        role: isSuperAdmin ? role : "employee",
      });
      if (res.ok) {
        setFullName("");
        setEmail("");
        setEmailWarning(res.emailSent === false ? res.emailWarning ?? "Email delivery failed." : null);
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
      title="Invite Vimi Magic Member"
      description="Only invited users can activate an account and sign in via Resend email verification."
      maxWidthClass="max-w-md"
    >
      {createdInviteUrl ? (
        <div className="space-y-4">
          {emailWarning ? (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-amber-600" />
                Invitation Created — Email Delivery Failed
              </div>
              <p className="text-amber-800/90">{emailWarning}</p>
              <p className="text-amber-800/90">
                Copy and share the active link below directly:
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Invitation Created & Email Sent
              </div>
              <p className="text-emerald-800/90">
                An email invitation was dispatched via Resend. You can also copy this single-use activation link:
              </p>
            </div>
          )}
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
              placeholder="priya@vimimagic.in"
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
                Assigned Role
              </label>
              <span className="text-[11px] font-medium text-[#676879]">
                Admin Slots: {activeAdmins} / {maxAdmins} (excl. Super Admin)
              </span>
            </div>
            <select
              value={isSuperAdmin ? role : "employee"}
              disabled={!isSuperAdmin}
              onChange={(e) => setRole(e.target.value as InvitableRole)}
              className="h-8 w-full rounded-[4px] border border-[#c3c6d4] bg-white px-2.5 text-[13px] text-[#323338] focus:border-[#0073ea] focus:outline-none disabled:bg-[#f5f6f8]"
            >
              <option value="employee">
                Employee — My Work, assigned boards & daily check-ins
              </option>
              {isSuperAdmin && (
                <option value="admin" disabled={adminSlotsFull}>
                  Admin — Organization operations & team management{" "}
                  {adminSlotsFull ? `(Limit reached: ${activeAdmins}/${maxAdmins})` : ""}
                </option>
              )}
            </select>
            {!isSuperAdmin && (
              <p className="mt-1.5 text-[11px] text-[#676879]">
                Only the Super Admin can invite additional Administrators.
              </p>
            )}
            {isSuperAdmin && adminSlotsFull && (
              <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-amber-700">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                Maximum of {maxAdmins} active additional administrators reached.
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
