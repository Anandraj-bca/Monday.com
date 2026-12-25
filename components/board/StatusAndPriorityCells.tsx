"use client";

import React, { useState } from "react";
import { PRIORITY_MAP, STATUS_MAP, TASK_PRIORITIES, TASK_STATUSES } from "@/config/statuses";
import type { TaskPriority, TaskStatus } from "@/types/domain";

export function StatusCell({
  status,
  onChange,
}: {
  status: TaskStatus;
  onChange: (next: TaskStatus) => void;
}) {
  const [open, setOpen] = useState(false);
  const meta = STATUS_MAP[status];

  return (
    <div className="relative h-full w-full">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-full w-full items-center justify-center px-2 text-[12.5px] font-medium text-white transition-opacity hover:opacity-95 cursor-pointer"
        style={{ backgroundColor: meta.bg }}
      >
        <span className="truncate">{meta.label}</span>
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setOpen(false)}
          />
          <div className="absolute left-1/2 top-full z-40 mt-1 w-40 -translate-x-1/2 rounded-[8px] border border-[#d0d4e4] bg-white p-2 shadow-xl space-y-1.5">
            {TASK_STATUSES.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className="flex h-8 w-full items-center justify-center rounded-[4px] text-xs font-medium text-white transition-transform hover:scale-[1.02] cursor-pointer"
                style={{ backgroundColor: opt.bg }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function PriorityCell({
  priority,
  onChange,
}: {
  priority: TaskPriority;
  onChange: (next: TaskPriority) => void;
}) {
  const [open, setOpen] = useState(false);
  const meta = PRIORITY_MAP[priority];

  return (
    <div className="relative h-full w-full">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-full w-full items-center justify-center px-2 text-[12px] font-medium text-white hover:opacity-95 cursor-pointer"
        style={{ backgroundColor: meta.bg }}
      >
        {meta.label}
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setOpen(false)}
          />
          <div className="absolute left-1/2 top-full z-40 mt-1 w-36 -translate-x-1/2 rounded-[8px] border border-[#d0d4e4] bg-white p-2 shadow-xl space-y-1.5">
            {TASK_PRIORITIES.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className="flex h-7 w-full items-center justify-center rounded-[4px] text-xs font-medium text-white hover:opacity-95 cursor-pointer"
                style={{ backgroundColor: opt.bg }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
