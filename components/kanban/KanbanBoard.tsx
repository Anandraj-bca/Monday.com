"use client";

import React, { useState } from "react";
import { AlertCircle, Calendar, CheckCircle2, Plus } from "lucide-react";
import { PRIORITY_MAP, TASK_STATUSES } from "@/config/statuses";
import { Avatar } from "@/components/ui/avatar";
import { formatShortDate, isTaskOverdue } from "@/lib/utils/dates";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import type { EmployeeProfile, TaskItem, TaskStatus } from "@/types/domain";

export function KanbanBoard({
  boardId,
  defaultGroupId,
  tasks,
  profiles,
  onSelectTask,
}: {
  boardId: string;
  defaultGroupId: string;
  tasks: TaskItem[];
  profiles: EmployeeProfile[];
  onSelectTask: (taskId: string) => void;
}) {
  const { updateTask, createTask } = useWorkspaceStore();
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<TaskStatus | null>(null);
  const [draftByStatus, setDraftByStatus] = useState<Record<string, string>>({});

  const profileMap = new Map(profiles.map((p) => [p.id, p]));

  const handleDrop = async (status: TaskStatus) => {
    setDragOverStatus(null);
    if (!draggedTaskId) return;
    const task = tasks.find((t) => t.id === draggedTaskId);
    setDraggedTaskId(null);
    if (!task || task.status === status) return;
    await updateTask({ id: task.id, status });
  };

  return (
    <div className="flex-1 overflow-x-auto overflow-y-hidden px-4 sm:px-6 pb-16 pt-2">
      <div className="flex h-full min-w-max gap-3.5 items-start">
        {TASK_STATUSES.map((col) => {
          const columnTasks = tasks.filter((t) => t.status === col.value);
          const isOver = dragOverStatus === col.value;

          return (
            <div
              key={col.value}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverStatus(col.value);
              }}
              onDragLeave={() => {
                if (dragOverStatus === col.value) setDragOverStatus(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                void handleDrop(col.value);
              }}
              className={`flex max-h-full w-[244px] shrink-0 flex-col rounded-[8px] border transition-colors ${
                isOver
                  ? "border-[#0073ea] bg-[#eef5ff]/70"
                  : "border-[#d0d4e4] bg-[#f5f6f8]"
              }`}
            >
              {/* Colored Kanban Column Header */}
              <div
                className="flex items-center justify-between rounded-t-[7px] px-3 py-2.5 text-white"
                style={{ backgroundColor: col.bg }}
              >
                <span className="text-[13px] font-semibold">{col.label}</span>
                <span className="rounded-full bg-white/25 px-2 py-0.5 text-[11px] font-bold">
                  {columnTasks.length}
                </span>
              </div>

              {/* Cards */}
              <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
                {columnTasks.map((task) => {
                  const owner = task.ownerId
                    ? profileMap.get(task.ownerId)
                    : undefined;
                  const priority = PRIORITY_MAP[task.priority];
                  const overdue = isTaskOverdue(task.dueDate, task.status);
                  const done = task.status === "done";

                  return (
                    <div
                      key={task.id}
                      draggable
                      onDragStart={() => setDraggedTaskId(task.id)}
                      onDragEnd={() => {
                        setDraggedTaskId(null);
                        setDragOverStatus(null);
                      }}
                      onClick={() => onSelectTask(task.id)}
                      className="rounded-[6px] border border-[#d0d4e4] bg-white p-3 shadow-2xs hover:border-[#0073ea] hover:shadow-sm transition-all cursor-grab active:cursor-grabbing space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-[13px] font-semibold text-[#323338] leading-snug">
                          {task.title}
                        </h3>
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-white shrink-0"
                          style={{ backgroundColor: priority.bg }}
                        >
                          {priority.label}
                        </span>
                      </div>

                      {task.description ? (
                        <p className="text-[11.5px] text-[#676879] line-clamp-2">
                          {task.description}
                        </p>
                      ) : null}

                      <div className="flex items-center justify-between pt-1 border-t border-[#e6e9ef]">
                        <div className="flex items-center gap-1.5">
                          <Avatar
                            name={owner?.fullName}
                            color={owner?.avatarColor}
                            unassigned={!owner}
                            size="xs"
                          />
                          <span className="text-[11px] text-[#676879] truncate max-w-[100px]">
                            {owner?.fullName ?? "Unassigned"}
                          </span>
                        </div>

                        {task.dueDate ? (
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] ${
                              done
                                ? "text-[#00c875] line-through"
                                : overdue
                                  ? "text-[#df2f4a] font-semibold"
                                  : "text-[#676879]"
                            }`}
                          >
                            {done ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : overdue ? (
                              <AlertCircle className="h-3 w-3" />
                            ) : (
                              <Calendar className="h-3 w-3" />
                            )}
                            {formatShortDate(task.dueDate)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Quick Add Card */}
              {defaultGroupId && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const title = (draftByStatus[col.value] ?? "").trim();
                    if (!title) return;
                    await createTask({
                      boardId,
                      groupId: defaultGroupId,
                      title,
                      status: col.value,
                    });
                    setDraftByStatus((prev) => ({ ...prev, [col.value]: "" }));
                  }}
                  className="border-t border-[#e6e9ef] p-2 bg-white/70 rounded-b-[7px]"
                >
                  <div className="flex items-center gap-1.5 rounded border border-transparent focus-within:border-[#0073ea] bg-white px-2 py-1">
                    <Plus className="h-3.5 w-3.5 text-[#676879]" />
                    <input
                      value={draftByStatus[col.value] ?? ""}
                      onChange={(e) =>
                        setDraftByStatus((prev) => ({
                          ...prev,
                          [col.value]: e.target.value,
                        }))
                      }
                      placeholder="Add task..."
                      className="w-full text-xs text-[#323338] placeholder:text-[#9699a6] focus:outline-none"
                    />
                  </div>
                </form>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
