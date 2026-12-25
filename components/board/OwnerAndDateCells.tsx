"use client";

import React, { useState } from "react";
import { AlertCircle, CheckCircle2, Clock, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { formatShortDate, isTaskOverdue } from "@/lib/utils/dates";
import type { EmployeeProfile, TaskStatus } from "@/types/domain";

export function OwnerCell({
  ownerId,
  assigneeIds,
  profiles,
  readOnly = false,
  onChangeOwner,
}: {
  ownerId: string | null;
  assigneeIds: string[];
  profiles: EmployeeProfile[];
  readOnly?: boolean;
  onChangeOwner: (nextOwnerId: string | null, nextAssignees: string[]) => void;
}) {
  const [open, setOpen] = useState(false);

  const selectedIds = Array.from(
    new Set([...(ownerId ? [ownerId] : []), ...assigneeIds]),
  );
  const selectedProfiles = selectedIds
    .map((id) => profiles.find((p) => p.id === id))
    .filter((p): p is EmployeeProfile => Boolean(p));

  const toggleMember = (memberId: string) => {
    if (readOnly) return;
    const exists = selectedIds.includes(memberId);
    const nextAssignees = exists
      ? selectedIds.filter((id) => id !== memberId)
      : [...selectedIds, memberId];
    const nextOwner = nextAssignees[0] ?? null;
    onChangeOwner(nextOwner, nextAssignees);
  };

  return (
    <div className="relative flex h-full w-full items-center justify-center">
      <button
        type="button"
        disabled={readOnly}
        onClick={() => {
          if (!readOnly) setOpen((prev) => !prev);
        }}
        className={`flex h-full w-full items-center justify-center ${
          readOnly ? "cursor-default" : "hover:bg-[#f5f6f8] cursor-pointer"
        }`}
        title={
          selectedProfiles.length > 0
            ? selectedProfiles.map((p) => p.fullName).join(", ")
            : "Assign owner"
        }
      >
        {selectedProfiles.length === 0 ? (
          <Avatar unassigned size="sm" />
        ) : selectedProfiles.length === 1 ? (
          <Avatar
            name={selectedProfiles[0].fullName}
            color={selectedProfiles[0].avatarColor}
            size="sm"
          />
        ) : (
          <div className="flex items-center -space-x-1.5">
            {selectedProfiles.slice(0, 2).map((p) => (
              <Avatar key={p.id} name={p.fullName} color={p.avatarColor} size="xs" />
            ))}
            {selectedProfiles.length > 2 && (
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#e6e9ef] text-[9px] font-bold text-[#323338] ring-1 ring-white">
                +{selectedProfiles.length - 2}
              </span>
            )}
          </div>
        )}
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setOpen(false)}
          />
          <div className="absolute left-1/2 top-full z-40 mt-1 w-56 -translate-x-1/2 rounded-[8px] border border-[#d0d4e4] bg-white p-2 shadow-xl space-y-1">
            <div className="flex items-center justify-between px-1.5 py-1 text-[11px] font-semibold text-[#676879]">
              <span>Assign Team</span>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeOwner(null, []);
                    setOpen(false);
                  }}
                  className="text-[#df2f4a] hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            {profiles
              .filter((p) => p.isActive)
              .map((p) => {
                const isSelected = selectedIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleMember(p.id)}
                    className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-[#f5f6f8] cursor-pointer ${
                      isSelected ? "bg-[#eef5ff] font-semibold text-[#0073ea]" : ""
                    }`}
                  >
                    <Avatar name={p.fullName} color={p.avatarColor} size="xs" />
                    <span className="truncate flex-1">{p.fullName}</span>
                    {isSelected && <span className="text-[10px]">✓</span>}
                  </button>
                );
              })}
          </div>
        </>
      )}
    </div>
  );
}

export function DueDateCell({
  dueDate,
  status,
  onChange,
}: {
  dueDate: string | null;
  status: TaskStatus;
  onChange: (nextDate: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const overdue = isTaskOverdue(dueDate, status);
  const done = status === "done";

  return (
    <div className="relative flex h-full w-full items-center justify-center">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-full w-full items-center justify-center gap-1.5 px-2 text-[12.5px] text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
      >
        {dueDate ? (
          <>
            {done ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-[#00c875] shrink-0" />
            ) : overdue ? (
              <AlertCircle className="h-3.5 w-3.5 text-[#df2f4a] shrink-0" />
            ) : (
              <Clock className="h-3.5 w-3.5 text-[#676879] shrink-0" />
            )}
            <span
              className={
                done
                  ? "line-through text-[#676879]"
                  : overdue
                    ? "text-[#df2f4a] font-medium"
                    : "text-[#323338]"
              }
            >
              {formatShortDate(dueDate)}
            </span>
          </>
        ) : (
          <span className="text-[11px] text-[#9699a6]">Set date</span>
        )}
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setOpen(false)}
          />
          <div className="absolute left-1/2 top-full z-40 mt-1 w-48 -translate-x-1/2 rounded-[8px] border border-[#d0d4e4] bg-white p-2.5 shadow-xl space-y-2">
            <input
              type="date"
              value={dueDate ? dueDate.slice(0, 10) : ""}
              onChange={(e) => {
                onChange(e.target.value || null);
                setOpen(false);
              }}
              className="h-8 w-full rounded border border-[#c3c6d4] px-2 text-xs text-[#323338]"
            />
            {dueDate && (
              <button
                type="button"
                onClick={() => {
                  onChange(null);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-center gap-1 rounded bg-[#f5f6f8] py-1 text-[11px] font-medium text-[#676879] hover:text-[#df2f4a] cursor-pointer"
              >
                <X className="h-3 w-3" />
                Clear date
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
