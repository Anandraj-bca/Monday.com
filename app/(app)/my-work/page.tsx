"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarCheck2 } from "lucide-react";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { STATUS_MAP, TASK_STATUSES } from "@/config/statuses";
import { formatShortDate, isTaskDueToday, isTaskOverdue } from "@/lib/utils/dates";
import type { TaskStatus } from "@/types/domain";

export default function MyWorkPage() {
  const { state, currentUser, updateTask } = useWorkspaceStore();
  const [scope, setScope] = useState<"mine" | "all">("mine");

  const sections = useMemo(() => {
    if (!state) return [];
    const uid = currentUser?.id;
    const base =
      scope === "mine"
        ? state.tasks.filter(
            (t) =>
              t.ownerId === uid || (uid ? t.assigneeIds.includes(uid) : false),
          )
        : state.tasks;

    return [
      {
        id: "overdue",
        title: "Overdue",
        color: "#df2f4a",
        tasks: base.filter((t) => isTaskOverdue(t.dueDate, t.status)),
      },
      {
        id: "today",
        title: "Today",
        color: "#fdab3d",
        tasks: base.filter(
          (t) => t.status !== "done" && isTaskDueToday(t.dueDate),
        ),
      },
      {
        id: "upcoming",
        title: "Upcoming & Open",
        color: "#0073ea",
        tasks: base.filter(
          (t) =>
            t.status !== "done" &&
            !isTaskOverdue(t.dueDate, t.status) &&
            !isTaskDueToday(t.dueDate),
        ),
      },
      {
        id: "done",
        title: "Completed",
        color: "#00c875",
        tasks: base.filter((t) => t.status === "done"),
      },
    ];
  }, [state, currentUser?.id, scope]);

  if (!state) return null;
  const boardMap = new Map(state.boards.map((b) => [b.id, b]));

  return (
    <div className="flex-1 overflow-y-auto bg-white p-5 sm:p-7 pb-20 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e6e9ef] pb-4">
        <div className="flex items-center gap-2.5">
          <CalendarCheck2 className="h-5 w-5 text-[#0073ea]" />
          <div>
            <h1 className="text-[20px] font-semibold text-[#323338]">My Work</h1>
            <p className="text-xs text-[#676879]">
              Tasks prioritized by deadline across Vimi Workspace boards.
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-[6px] border border-[#d0d4e4] p-0.5 bg-[#f5f6f8] text-xs">
          <button
            type="button"
            onClick={() => setScope("mine")}
            className={`rounded px-3 py-1 font-medium cursor-pointer ${
              scope === "mine" ? "bg-white text-[#0073ea] shadow-2xs" : "text-[#676879]"
            }`}
          >
            Assigned to me
          </button>
          <button
            type="button"
            onClick={() => setScope("all")}
            className={`rounded px-3 py-1 font-medium cursor-pointer ${
              scope === "all" ? "bg-white text-[#0073ea] shadow-2xs" : "text-[#676879]"
            }`}
          >
            All team tasks
          </button>
        </div>
      </div>

      <div className="space-y-5">
        {sections.map((section) => (
          <div key={section.id} className="space-y-2">
            <div className="flex items-center gap-2">
              <span
                className="text-sm font-semibold"
                style={{ color: section.color }}
              >
                {section.title}
              </span>
              <span className="text-xs text-[#676879]">
                {section.tasks.length} items
              </span>
            </div>

            <div
              className="rounded-[6px] border border-[#d0d4e4] border-l-[5px] divide-y divide-[#e6e9ef] bg-white"
              style={{ borderLeftColor: section.color }}
            >
              {section.tasks.length === 0 ? (
                <div className="px-4 py-3 text-xs text-[#9699a6]">
                  No tasks in this section.
                </div>
              ) : (
                section.tasks.map((task) => {
                  const statusMeta = STATUS_MAP[task.status];
                  const board = boardMap.get(task.boardId);
                  return (
                    <div
                      key={task.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-[13px] hover:bg-[#f5f6f8]"
                    >
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/boards/${task.boardId}?task=${task.id}`}
                          className="font-medium text-[#323338] hover:text-[#0073ea]"
                        >
                          {task.title}
                        </Link>
                        <div className="text-[11px] text-[#676879]">
                          {board?.name ?? "Board"}
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        {task.dueDate && (
                          <span className="text-xs text-[#676879]">
                            {formatShortDate(task.dueDate)}
                          </span>
                        )}
                        <select
                          value={task.status}
                          onChange={(e) =>
                            void updateTask({
                              id: task.id,
                              status: e.target.value as TaskStatus,
                            })
                          }
                          className="h-7 rounded px-2.5 text-xs font-medium text-white cursor-pointer"
                          style={{ backgroundColor: statusMeta.bg }}
                        >
                          {TASK_STATUSES.map((s) => (
                            <option
                              key={s.value}
                              value={s.value}
                              className="bg-white text-[#323338]"
                            >
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
