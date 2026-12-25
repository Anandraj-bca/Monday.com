"use client";

import React, { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { TASK_PRIORITIES, TASK_STATUSES } from "@/config/statuses";
import type { TaskGroup, TaskPriority, TaskStatus } from "@/types/domain";

export function NewTaskModal({
  open,
  onClose,
  boardId,
  groups,
  defaultGroupId,
}: {
  open: boolean;
  onClose: () => void;
  boardId: string;
  groups: TaskGroup[];
  defaultGroupId?: string;
}) {
  const { state, currentUser, createTask } = useWorkspaceStore();
  const isAdmin =
    currentUser?.role === "admin" || currentUser?.role === "super_admin";
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [groupId, setGroupId] = useState(defaultGroupId || groups[0]?.id || "");
  const [ownerId, setOwnerId] = useState<string>("");
  const [status, setStatus] = useState<TaskStatus>("not_started");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [dueDate, setDueDate] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetGroupId = groupId || groups[0]?.id;
    if (!title.trim() || !targetGroupId) return;
    const effectiveOwner = isAdmin
      ? ownerId || null
      : currentUser?.id ?? null;
    await createTask({
      boardId,
      groupId: targetGroupId,
      title: title.trim(),
      description: description.trim(),
      ownerId: effectiveOwner,
      assigneeIds: effectiveOwner ? [effectiveOwner] : [],
      status,
      priority,
      dueDate: dueDate || null,
    });
    setTitle("");
    setDescription("");
    setDueDate("");
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create New Task"
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="block text-xs font-medium text-[#323338] mb-1">
            Task Title
          </label>
          <Input
            autoFocus
            required
            placeholder="e.g. Launch campaign creative assets"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#323338] mb-1">
            Description
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Add context or deliverables..."
            className="w-full rounded-[4px] border border-[#c3c6d4] p-2 text-xs text-[#323338] focus:border-[#0073ea] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Group
            </label>
            <select
              value={groupId || groups[0]?.id || ""}
              onChange={(e) => setGroupId(e.target.value)}
              className="h-8 w-full rounded-[4px] border border-[#c3c6d4] px-2 text-xs"
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Owner
            </label>
            {isAdmin ? (
              <select
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
                className="h-8 w-full rounded-[4px] border border-[#c3c6d4] px-2 text-xs"
              >
                <option value="">Unassigned</option>
                {(state?.profiles ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName}
                  </option>
                ))}
              </select>
            ) : (
              <div className="h-8 w-full rounded-[4px] border border-[#e6e9ef] bg-[#f6f7fb] px-2.5 flex items-center text-xs text-[#676879]">
                {currentUser?.fullName ?? "Me"} (Self-assigned)
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              className="h-8 w-full rounded-[4px] border border-[#c3c6d4] px-2 text-xs"
            >
              {TASK_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Priority
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="h-8 w-full rounded-[4px] border border-[#c3c6d4] px-2 text-xs"
            >
              {TASK_PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Due Date
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="h-8 w-full rounded-[4px] border border-[#c3c6d4] px-2 text-xs"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Create Task
          </Button>
        </div>
      </form>
    </Modal>
  );
}
