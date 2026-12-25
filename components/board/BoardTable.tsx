"use client";

import React, { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  FileText,
  Info,
  MessageSquarePlus,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { Avatar } from "@/components/ui/avatar";
import { ConfirmDialog } from "@/components/ui/modal";
import { StatusCell, PriorityCell } from "./StatusAndPriorityCells";
import { DueDateCell, OwnerCell } from "./OwnerAndDateCells";
import { getGroupStatusDistribution } from "@/lib/services/dashboard-service";
import { formatDateRangePill, formatRelativeTimestamp } from "@/lib/utils/dates";
import { GROUP_COLORS } from "@/config/statuses";
import type {
  BoardColumnKey,
  EmployeeProfile,
  TaskGroup,
  TaskItem,
} from "@/types/domain";

export interface DisplayGroup {
  id: string;
  title: string;
  color: string;
  isCollapsed: boolean;
  isRealGroup: boolean;
  tasks: TaskItem[];
}

export function BoardTable({
  boardId,
  groups,
  allBoardGroups,
  visibleColumns,
  profiles,
  onSelectTask,
}: {
  boardId: string;
  groups: DisplayGroup[];
  allBoardGroups: TaskGroup[];
  visibleColumns: BoardColumnKey[];
  profiles: EmployeeProfile[];
  onSelectTask: (taskId: string) => void;
}) {
  const {
    state,
    currentUser,
    createTask,
    updateTask,
    deleteTask,
    updateGroup,
    deleteGroup,
    uploadAttachment,
  } = useWorkspaceStore();
  const isAdmin =
    currentUser?.role === "admin" || currentUser?.role === "super_admin";

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [newTaskDrafts, setNewTaskDrafts] = useState<Record<string, string>>({});
  const [groupMenuId, setGroupMenuId] = useState<string | null>(null);
  const [renamingGroupId, setRenamingGroupId] = useState<string | null>(null);
  const [groupTitleDraft, setGroupTitleDraft] = useState("");
  const [rowMenuId, setRowMenuId] = useState<string | null>(null);
  const [deleteGroupTarget, setDeleteGroupTarget] = useState<DisplayGroup | null>(
    null,
  );

  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  const attachmentsByTask = new Map<string, number>();
  const firstAttachmentByTask = new Map<string, { name: string; path: string }>();
  for (const att of state?.attachments ?? []) {
    attachmentsByTask.set(att.taskId, (attachmentsByTask.get(att.taskId) ?? 0) + 1);
    if (!firstAttachmentByTask.has(att.taskId)) {
      firstAttachmentByTask.set(att.taskId, {
        name: att.fileName,
        path: att.filePath,
      });
    }
  }
  const commentCounts = new Map<string, number>();
  for (const c of state?.comments ?? []) {
    commentCounts.set(c.taskId, (commentCounts.get(c.taskId) ?? 0) + 1);
  }

  const showCol = (key: BoardColumnKey) => visibleColumns.includes(key);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleBulkDelete = async () => {
    for (const id of selectedIds) {
      await deleteTask(id);
    }
    setSelectedIds([]);
  };

  const handleMoveGroupOrder = async (group: DisplayGroup, direction: -1 | 1) => {
    const idx = allBoardGroups.findIndex((g) => g.id === group.id);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= allBoardGroups.length) return;
    const neighbor = allBoardGroups[swapIdx];
    await updateGroup({ id: group.id, position: neighbor.position });
    await updateGroup({ id: neighbor.id, position: idx });
  };

  return (
    <div className="flex-1 overflow-auto px-4 sm:px-6 pb-20 space-y-6">
      {/* Bulk Selection Action Bar */}
      {selectedIds.length > 0 && (
        <div className="sticky top-2 z-20 flex items-center justify-between rounded-lg border border-[#0073ea]/40 bg-[#eef5ff] px-4 py-2 text-xs shadow-sm">
          <span className="font-semibold text-[#0060b9]">
            {selectedIds.length} task(s) selected
          </span>
          <div className="flex items-center gap-2">
            <select
              defaultValue=""
              onChange={async (e) => {
                const targetGroupId = e.target.value;
                if (!targetGroupId) return;
                for (const id of selectedIds) {
                  await updateTask({ id, groupId: targetGroupId });
                }
                setSelectedIds([]);
              }}
              className="h-7 rounded border border-[#c3c6d4] bg-white px-2 text-xs"
            >
              <option value="" disabled>
                Move to group...
              </option>
              {allBoardGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
            {isAdmin && (
              <button
                type="button"
                onClick={() => void handleBulkDelete()}
                className="rounded bg-[#df2f4a] px-2.5 py-1 font-medium text-white hover:bg-[#c5243d] cursor-pointer"
              >
                Delete selected
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="rounded px-2 py-1 text-[#676879] hover:bg-white cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {groups.map((group) => {
        const statusSegments = getGroupStatusDistribution(group.tasks);
        const datePill = formatDateRangePill(group.tasks.map((t) => t.dueDate));
        const allInGroupSelected =
          group.tasks.length > 0 &&
          group.tasks.every((t) => selectedIds.includes(t.id));

        return (
          <section key={group.id} className="min-w-[740px]">
            {/* Group Header */}
            <div className="group/gh flex items-center justify-between mb-2">
              <div className="relative flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (group.isRealGroup) {
                      void updateGroup({
                        id: group.id,
                        isCollapsed: !group.isCollapsed,
                      });
                    }
                  }}
                  className="rounded p-0.5 hover:bg-[#f5f6f8] cursor-pointer"
                  style={{ color: group.color }}
                  aria-label={`Toggle ${group.title}`}
                >
                  {group.isCollapsed ? (
                    <ChevronRight className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>

                {renamingGroupId === group.id ? (
                  <input
                    autoFocus
                    value={groupTitleDraft}
                    onChange={(e) => setGroupTitleDraft(e.target.value)}
                    onBlur={async () => {
                      if (groupTitleDraft.trim()) {
                        await updateGroup({
                          id: group.id,
                          title: groupTitleDraft.trim(),
                        });
                      }
                      setRenamingGroupId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                      if (e.key === "Escape") setRenamingGroupId(null);
                    }}
                    className="h-7 rounded border border-[#0073ea] px-2 text-[15px] font-semibold focus:outline-none"
                  />
                ) : (
                  <h2
                    className="text-[16px] font-semibold tracking-tight cursor-pointer"
                    style={{ color: group.color }}
                    onDoubleClick={() => {
                      if (!group.isRealGroup) return;
                      setRenamingGroupId(group.id);
                      setGroupTitleDraft(group.title);
                    }}
                  >
                    {group.title}
                  </h2>
                )}

                <span className="ml-1.5 text-[12px] text-[#676879]">
                  {group.tasks.length === 0
                    ? "No Tasks"
                    : `${group.tasks.length} ${group.tasks.length === 1 ? "Task" : "Tasks"}`}
                </span>

                {group.isRealGroup && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setGroupMenuId(
                          groupMenuId === group.id ? null : group.id,
                        )
                      }
                      className="ml-1 opacity-0 group-hover/gh:opacity-100 rounded p-1 text-[#676879] hover:bg-[#f5f6f8] cursor-pointer"
                      aria-label={`Group options for ${group.title}`}
                    >
                      <MoreHorizontal className="h-3.5 w-3.5" />
                    </button>

                    {groupMenuId === group.id && (
                      <>
                        <div
                          className="fixed inset-0 z-30"
                          onClick={() => setGroupMenuId(null)}
                        />
                        <div className="absolute left-0 top-7 z-40 w-48 rounded-lg border border-[#d0d4e4] bg-white py-1.5 shadow-xl">
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingGroupId(group.id);
                              setGroupTitleDraft(group.title);
                              setGroupMenuId(null);
                            }}
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5 text-[#676879]" />
                            Rename group
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void handleMoveGroupOrder(group, -1);
                              setGroupMenuId(null);
                            }}
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
                          >
                            <ArrowUp className="h-3.5 w-3.5 text-[#676879]" />
                            Move group up
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void handleMoveGroupOrder(group, 1);
                              setGroupMenuId(null);
                            }}
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
                          >
                            <ArrowDown className="h-3.5 w-3.5 text-[#676879]" />
                            Move group down
                          </button>
                          <div className="px-3 py-1.5">
                            <div className="text-[10.5px] text-[#676879] mb-1">
                              Group color
                            </div>
                            <div className="flex gap-1.5">
                              {GROUP_COLORS.map((c) => (
                                <button
                                  key={c}
                                  type="button"
                                  onClick={() => {
                                    void updateGroup({ id: group.id, color: c });
                                    setGroupMenuId(null);
                                  }}
                                  className="h-4 w-4 rounded-full cursor-pointer"
                                  style={{ backgroundColor: c }}
                                />
                              ))}
                            </div>
                          </div>
                          {isAdmin && allBoardGroups.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteGroupTarget(group);
                                setGroupMenuId(null);
                              }}
                              className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-[#df2f4a] hover:bg-[#fff0f2] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete group
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            {!group.isCollapsed && (
              <>
                {/* Main Table Card with Monday.com colored left accent stripe */}
                <div
                  className="rounded-[6px] border border-[#d0d4e4] bg-white border-l-[6px]"
                  style={{ borderLeftColor: group.color }}
                >
                  {/* Column Headers */}
                  <div className="flex h-9 items-center border-b border-[#e6e9ef] text-[12.5px] font-medium text-[#323338] bg-white rounded-tr-[5px]">
                    <div className="flex h-full w-10 items-center justify-center border-r border-[#e6e9ef] shrink-0">
                      <input
                        type="checkbox"
                        checked={allInGroupSelected}
                        onChange={() => {
                          if (allInGroupSelected) {
                            const ids = new Set(group.tasks.map((t) => t.id));
                            setSelectedIds((prev) =>
                              prev.filter((id) => !ids.has(id)),
                            );
                          } else {
                            setSelectedIds((prev) =>
                              Array.from(
                                new Set([...prev, ...group.tasks.map((t) => t.id)]),
                              ),
                            );
                          }
                        }}
                        className="h-3.5 w-3.5 accent-[#0073ea] cursor-pointer"
                        aria-label={`Select all tasks in ${group.title}`}
                      />
                    </div>

                    <div className="flex h-full flex-1 min-w-[190px] items-center justify-center border-r border-[#e6e9ef] px-3">
                      Task
                    </div>

                    {showCol("owner") && (
                      <div className="flex h-full w-[76px] items-center justify-center border-r border-[#e6e9ef] shrink-0">
                        Owner
                      </div>
                    )}

                    {showCol("status") && (
                      <div className="flex h-full w-[132px] items-center justify-center gap-1 border-r border-[#e6e9ef] shrink-0">
                        <span>Status</span>
                        <Info className="h-3 w-3 text-[#9699a6]" />
                      </div>
                    )}

                    {showCol("dueDate") && (
                      <div className="flex h-full w-[116px] items-center justify-center gap-1 border-r border-[#e6e9ef] shrink-0">
                        <span>Due date</span>
                        <Info className="h-3 w-3 text-[#9699a6]" />
                      </div>
                    )}

                    {showCol("lastUpdated") && (
                      <div className="flex h-full w-[116px] items-center justify-center border-r border-[#e6e9ef] shrink-0">
                        Last updated
                      </div>
                    )}

                    {showCol("files") && (
                      <div className="flex h-full w-[114px] items-center justify-center border-r border-[#e6e9ef] shrink-0">
                        Files
                      </div>
                    )}

                    {showCol("priority") && (
                      <div className="flex h-full w-[104px] items-center justify-center shrink-0">
                        Priority
                      </div>
                    )}
                  </div>

                  {/* Task Rows */}
                  {group.tasks.map((task) => {
                    const isChecked = selectedIds.includes(task.id);
                    const updater = profileMap.get(task.updatedBy);
                    const attCount = attachmentsByTask.get(task.id) ?? 0;
                    const firstAtt = firstAttachmentByTask.get(task.id);
                    const commentCount = commentCounts.get(task.id) ?? 0;

                    return (
                      <div
                        key={task.id}
                        className={`group/row flex h-[38px] items-center border-b border-[#e6e9ef] text-[13px] transition-colors ${
                          isChecked ? "bg-[#eef5ff]" : "hover:bg-[#f5f6f8]"
                        }`}
                      >
                        {/* Row Checkbox */}
                        <div className="flex h-full w-10 items-center justify-center border-r border-[#e6e9ef] shrink-0">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelect(task.id)}
                            className="h-3.5 w-3.5 accent-[#0073ea] cursor-pointer"
                            aria-label={`Select ${task.title}`}
                          />
                        </div>

                        {/* Task Title + Inline Edit + Row Menu + 💬+ Drawer Trigger */}
                        <div className="relative flex h-full flex-1 min-w-[190px] items-center justify-between border-r border-[#e6e9ef]">
                          <div className="flex flex-1 items-center min-w-0 px-3">
                            {editingTaskId === task.id ? (
                              <input
                                autoFocus
                                value={editingTitle}
                                onChange={(e) => setEditingTitle(e.target.value)}
                                onBlur={async () => {
                                  if (
                                    editingTitle.trim() &&
                                    editingTitle.trim() !== task.title
                                  ) {
                                    await updateTask({
                                      id: task.id,
                                      title: editingTitle.trim(),
                                    });
                                  }
                                  setEditingTaskId(null);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") e.currentTarget.blur();
                                  if (e.key === "Escape") setEditingTaskId(null);
                                }}
                                className="h-6 w-full rounded border border-[#0073ea] bg-white px-1.5 text-[13px] focus:outline-none"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTaskId(task.id);
                                  setEditingTitle(task.title);
                                }}
                                className="truncate text-left text-[#323338] hover:text-[#0073ea] cursor-text w-full"
                                title="Click to edit title inline"
                              >
                                {task.title}
                              </button>
                            )}
                          </div>

                          <div className="flex items-center h-full shrink-0">
                            {/* Row Context Menu */}
                            <div className="relative">
                              <button
                                type="button"
                                onClick={() =>
                                  setRowMenuId(rowMenuId === task.id ? null : task.id)
                                }
                                className="opacity-0 group-hover/row:opacity-100 rounded p-1 text-[#676879] hover:bg-white cursor-pointer mr-1"
                                aria-label={`Task actions for ${task.title}`}
                              >
                                <MoreHorizontal className="h-3.5 w-3.5" />
                              </button>
                              {rowMenuId === task.id && (
                                <>
                                  <div
                                    className="fixed inset-0 z-30"
                                    onClick={() => setRowMenuId(null)}
                                  />
                                  <div className="absolute right-0 top-7 z-40 w-44 rounded-lg border border-[#d0d4e4] bg-white py-1 shadow-xl">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onSelectTask(task.id);
                                        setRowMenuId(null);
                                      }}
                                      className="block w-full px-3 py-1.5 text-left text-xs text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
                                    >
                                      Open task details
                                    </button>
                                    <div className="px-3 py-1 text-[10px] font-semibold uppercase text-[#9699a6]">
                                      Move to Group
                                    </div>
                                    {allBoardGroups
                                      .filter((g) => g.id !== task.groupId)
                                      .map((g) => (
                                        <button
                                          key={g.id}
                                          type="button"
                                          onClick={() => {
                                            void updateTask({
                                              id: task.id,
                                              groupId: g.id,
                                            });
                                            setRowMenuId(null);
                                          }}
                                          className="block w-full px-3 py-1 text-left text-xs text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
                                        >
                                          → {g.title}
                                        </button>
                                      ))}
                                    {isAdmin && (
                                      <>
                                        <div className="my-1 border-t border-[#e6e9ef]" />
                                        <button
                                          type="button"
                                          onClick={() => {
                                            void deleteTask(task.id);
                                            setRowMenuId(null);
                                          }}
                                          className="block w-full px-3 py-1.5 text-left text-xs text-[#df2f4a] hover:bg-[#fff0f2] cursor-pointer"
                                        >
                                          Delete task
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </>
                              )}
                            </div>

                            {/* 💬+ Drawer Button matching Screenshot 2 */}
                            <button
                              type="button"
                              onClick={() => onSelectTask(task.id)}
                              className="flex h-full w-11 items-center justify-center border-l border-[#e6e9ef] text-[#676879] hover:text-[#0073ea] hover:bg-[#eef5ff]/60 cursor-pointer relative"
                              title="Open task details & updates"
                              aria-label={`Open details for ${task.title}`}
                            >
                              <MessageSquarePlus className="h-4 w-4" strokeWidth={1.6} />
                              {commentCount > 0 && (
                                <span className="absolute right-1.5 top-1.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[#0073ea] px-1 text-[9px] font-bold text-white">
                                  {commentCount}
                                </span>
                              )}
                            </button>
                          </div>
                        </div>

                        {/* Owner Cell */}
                        {showCol("owner") && (
                          <div className="h-full w-[76px] border-r border-[#e6e9ef] shrink-0">
                            <OwnerCell
                              ownerId={task.ownerId}
                              assigneeIds={task.assigneeIds}
                              profiles={profiles}
                              readOnly={!isAdmin}
                              onChangeOwner={(ownerId, assigneeIds) =>
                                void updateTask({
                                  id: task.id,
                                  ownerId,
                                  assigneeIds,
                                })
                              }
                            />
                          </div>
                        )}

                        {/* Full-bleed Status Cell */}
                        {showCol("status") && (
                          <div className="h-full w-[132px] border-r border-[#e6e9ef] shrink-0">
                            <StatusCell
                              status={task.status}
                              onChange={(status) =>
                                void updateTask({ id: task.id, status })
                              }
                            />
                          </div>
                        )}

                        {/* Due Date Cell */}
                        {showCol("dueDate") && (
                          <div className="h-full w-[116px] border-r border-[#e6e9ef] shrink-0">
                            <DueDateCell
                              dueDate={task.dueDate}
                              status={task.status}
                              onChange={(dueDate) =>
                                void updateTask({ id: task.id, dueDate })
                              }
                            />
                          </div>
                        )}

                        {/* Last Updated Cell */}
                        {showCol("lastUpdated") && (
                          <div className="flex h-full w-[116px] items-center gap-1.5 border-r border-[#e6e9ef] px-2.5 text-xs text-[#676879] shrink-0">
                            <Avatar
                              name={updater?.fullName ?? "Vimi"}
                              color={updater?.avatarColor}
                              size="xs"
                            />
                            <span className="truncate">
                              {formatRelativeTimestamp(task.updatedAt)}
                            </span>
                          </div>
                        )}

                        {/* Files Cell */}
                        {showCol("files") && (
                          <div className="flex h-full w-[114px] items-center justify-center border-r border-[#e6e9ef] px-1.5 shrink-0">
                            {firstAtt ? (
                              <div className="flex items-center gap-1 min-w-0">
                                <button
                                  type="button"
                                  onClick={() => onSelectTask(task.id)}
                                  className="inline-flex items-center gap-1 rounded bg-[#eef5ff] px-1.5 py-0.5 text-[11px] font-medium text-[#0073ea] truncate max-w-[82px] cursor-pointer"
                                  title={firstAtt.name}
                                >
                                  <FileText className="h-3 w-3 shrink-0" />
                                  <span className="truncate">{firstAtt.name}</span>
                                </button>
                                {attCount > 1 && (
                                  <span className="text-[10px] font-semibold text-[#676879]">
                                    +{attCount - 1}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <label
                                className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-[#9699a6] hover:bg-[#f5f6f8] hover:text-[#0073ea] cursor-pointer"
                                title="Upload file"
                              >
                                <Paperclip className="h-3 w-3" />
                                <span>Add</span>
                                <input
                                  type="file"
                                  className="hidden"
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (file) await uploadAttachment(task.id, file);
                                    e.target.value = "";
                                  }}
                                />
                              </label>
                            )}
                          </div>
                        )}

                        {/* Optional Priority Cell */}
                        {showCol("priority") && (
                          <div className="h-full w-[104px] shrink-0">
                            <PriorityCell
                              priority={task.priority}
                              onChange={(priority) =>
                                void updateTask({ id: task.id, priority })
                              }
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* + Add Task Inline Row */}
                  {group.isRealGroup && (
                    <div className="flex h-[36px] items-center rounded-br-[5px] bg-white">
                      <div className="flex h-full w-10 items-center justify-center border-r border-[#e6e9ef] shrink-0">
                        <input
                          type="checkbox"
                          disabled
                          className="h-3.5 w-3.5 opacity-35"
                          aria-hidden="true"
                        />
                      </div>
                      <form
                        className="flex flex-1 items-center px-3"
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const draft = (newTaskDrafts[group.id] ?? "").trim();
                          if (!draft) return;
                          await createTask({
                            boardId,
                            groupId: group.id,
                            title: draft,
                            ownerId: !isAdmin && currentUser ? currentUser.id : undefined,
                            assigneeIds:
                              !isAdmin && currentUser ? [currentUser.id] : undefined,
                            status:
                              group.title.toLowerCase() === "completed"
                                ? "done"
                                : group.title.toLowerCase() === "in progress"
                                  ? "working_on_it"
                                  : "not_started",
                          });
                          setNewTaskDrafts((prev) => ({
                            ...prev,
                            [group.id]: "",
                          }));
                        }}
                      >
                        <Plus className="h-3.5 w-3.5 text-[#9699a6] mr-1.5 shrink-0" />
                        <input
                          value={newTaskDrafts[group.id] ?? ""}
                          onChange={(e) =>
                            setNewTaskDrafts((prev) => ({
                              ...prev,
                              [group.id]: e.target.value,
                            }))
                          }
                          placeholder="Add task"
                          className="w-full text-[13px] text-[#323338] placeholder:text-[#676879] focus:outline-none"
                        />
                      </form>
                    </div>
                  )}
                </div>

                {/* Group Summary Row (Proportional Status Bar & Date Range Pill) */}
                <div className="flex h-8 items-center text-[11.5px] pl-[6px] mt-1">
                  <div className="w-10 shrink-0" />
                  <div className="flex-1 min-w-[190px]" />
                  {showCol("owner") && <div className="w-[76px] shrink-0" />}
                  {showCol("status") && (
                    <div className="flex w-[132px] items-center justify-center px-2 shrink-0">
                      <div className="flex h-5 w-full overflow-hidden rounded-[3px] bg-[#eceff8]">
                        {statusSegments.map((seg) => (
                          <div
                            key={seg.key}
                            style={{
                              width: `${seg.percentage}%`,
                              backgroundColor: seg.color,
                            }}
                            title={`${seg.label}: ${seg.count}`}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                  {showCol("dueDate") && (
                    <div className="flex w-[116px] items-center justify-center px-2 shrink-0">
                      <span
                        className={`inline-flex h-5 w-full items-center justify-center rounded-full px-2 text-[11px] font-semibold text-white ${
                          datePill === "-" ? "bg-[#c4c4c4]" : "bg-[#579bfc]"
                        }`}
                      >
                        {datePill}
                      </span>
                    </div>
                  )}
                  {showCol("lastUpdated") && <div className="w-[116px] shrink-0" />}
                  {showCol("files") && <div className="w-[114px] shrink-0" />}
                  {showCol("priority") && <div className="w-[104px] shrink-0" />}
                </div>
              </>
            )}
          </section>
        );
      })}

      <ConfirmDialog
        open={Boolean(deleteGroupTarget)}
        onClose={() => setDeleteGroupTarget(null)}
        title="Delete Group"
        message={`Delete group "${deleteGroupTarget?.title ?? ""}" and all tasks inside it?`}
        onConfirm={async () => {
          if (deleteGroupTarget) {
            await deleteGroup(deleteGroupTarget.id);
          }
        }}
      />
    </div>
  );
}
