"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Download,
  FileText,
  History,
  MessageSquare,
  Paperclip,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { PRIORITY_MAP, STATUS_MAP, TASK_PRIORITIES, TASK_STATUSES } from "@/config/statuses";
import { formatRelativeTimestamp, formatShortDate } from "@/lib/utils/dates";
import type { TaskItem, TaskPriority, TaskStatus } from "@/types/domain";

export function TaskDetailDrawer({
  task,
  onClose,
}: {
  task: TaskItem | null;
  onClose: () => void;
}) {
  const { state } = useWorkspaceStore();
  if (!task || !state) return null;

  return <TaskDetailDrawerBody key={task.id} task={task} onClose={onClose} />;
}

function TaskDetailDrawerBody({
  task,
  onClose,
}: {
  task: TaskItem;
  onClose: () => void;
}) {
  const {
    state,
    currentUser,
    updateTask,
    deleteTask,
    reviewTaskApproval,
    createComment,
    uploadAttachment,
    deleteAttachment,
    openAiWithPrompt,
  } = useWorkspaceStore();

  const isAdmin =
    currentUser?.role === "admin" || currentUser?.role === "super_admin";
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [commentBody, setCommentBody] = useState("");
  const [approvalNote, setApprovalNote] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [activeTab, setActiveTab] = useState<"updates" | "activity">("updates");
  const [uploading, setUploading] = useState(false);

  if (!state) return null;

  const profileMap = new Map(state.profiles.map((p) => [p.id, p]));
  const taskComments = state.comments
    .filter((c) => c.taskId === task.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const taskActivities = state.activities
    .filter((a) => a.taskId === task.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const taskAttachments = state.attachments.filter((a) => a.taskId === task.id);

  const handleSaveTitle = async () => {
    if (title.trim() && title.trim() !== task.title) {
      await updateTask({ id: task.id, title: title.trim() });
    }
  };

  const handleSaveDescription = async () => {
    if (description !== task.description) {
      await updateTask({ id: task.id, description });
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    await createComment(task.id, commentBody.trim());
    setCommentBody("");
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      await uploadAttachment(task.id, file);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const statusMeta = STATUS_MAP[task.status];
  const priorityMeta = PRIORITY_MAP[task.priority];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#323338]/25"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-label={`Task details for ${task.title}`}
        className="flex h-full w-full max-w-[480px] flex-col border-l border-[#d0d4e4] bg-white shadow-2xl"
      >
        {/* Top Drawer Bar */}
        <div className="flex items-center justify-between border-b border-[#e6e9ef] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span
              className="rounded px-2 py-0.5 text-[11px] font-semibold text-white"
              style={{ backgroundColor: statusMeta.bg }}
            >
              {statusMeta.label}
            </span>
            <button
              type="button"
              onClick={() =>
                openAiWithPrompt(
                  `Summarize task "${task.title}": description, comments, status, and next action.`,
                )
              }
              className="inline-flex items-center gap-1 rounded border border-[#d0d4e4] px-2 py-0.5 text-[11px] font-medium text-[#0073ea] hover:bg-[#eef5ff] cursor-pointer"
            >
              <Sparkles className="h-3 w-3" />
              Summarize
            </button>
          </div>
          <div className="flex items-center gap-1">
            {isAdmin && (
              <button
                type="button"
                onClick={async () => {
                  await deleteTask(task.id);
                  onClose();
                }}
                className="rounded p-1.5 text-[#676879] hover:bg-[#fff0f2] hover:text-[#df2f4a] cursor-pointer"
                title="Delete task"
                aria-label="Delete task"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1.5 text-[#676879] hover:bg-[#f5f6f8] cursor-pointer"
              aria-label="Close drawer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Editable Task Title */}
          <div>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => void handleSaveTitle()}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.currentTarget.blur();
                }
              }}
              className="w-full rounded px-1 py-0.5 text-[18px] font-semibold text-[#323338] hover:bg-[#f5f6f8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0073ea]"
            />
            <div className="mt-1 px-1 text-[11px] text-[#9699a6]">
              Created {formatShortDate(task.createdAt)} · Updated{" "}
              {formatRelativeTimestamp(task.updatedAt)}
            </div>
          </div>

          {/* Structured Properties Grid */}
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#e6e9ef] bg-[#fafbfc] p-3.5 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-[#676879] mb-1">
                Owner {isAdmin ? "" : "(Admin assigns)"}
              </label>
              <select
                disabled={!isAdmin}
                value={task.ownerId ?? ""}
                onChange={(e) => {
                  if (!isAdmin) return;
                  const nextOwner = e.target.value || null;
                  void updateTask({
                    id: task.id,
                    ownerId: nextOwner,
                    assigneeIds: nextOwner ? [nextOwner] : [],
                  });
                }}
                className="h-8 w-full rounded border border-[#c3c6d4] bg-white px-2 text-xs text-[#323338] disabled:bg-[#f5f6f8] disabled:opacity-80"
              >
                <option value="">Unassigned</option>
                {state.profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#676879] mb-1">
                Status
              </label>
              <select
                value={task.status}
                onChange={(e) =>
                  void updateTask({
                    id: task.id,
                    status: e.target.value as TaskStatus,
                  })
                }
                className="h-8 w-full rounded border border-[#c3c6d4] px-2 text-xs font-medium text-white"
                style={{ backgroundColor: statusMeta.bg }}
              >
                {TASK_STATUSES.map((s) => (
                  <option key={s.value} value={s.value} className="bg-white text-[#323338]">
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#676879] mb-1">
                Priority
              </label>
              <select
                value={task.priority}
                onChange={(e) =>
                  void updateTask({
                    id: task.id,
                    priority: e.target.value as TaskPriority,
                  })
                }
                className="h-8 w-full rounded border border-[#c3c6d4] px-2 text-xs font-medium text-white"
                style={{ backgroundColor: priorityMeta.bg }}
              >
                {TASK_PRIORITIES.map((p) => (
                  <option key={p.value} value={p.value} className="bg-white text-[#323338]">
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#676879] mb-1">
                Due Date
              </label>
              <div className="flex items-center gap-1">
                <div className="relative flex-1">
                  <Calendar className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-[#676879]" />
                  <input
                    type="date"
                    value={task.dueDate ? task.dueDate.slice(0, 10) : ""}
                    onChange={(e) =>
                      void updateTask({
                        id: task.id,
                        dueDate: e.target.value || null,
                      })
                    }
                    className="h-8 w-full rounded border border-[#c3c6d4] bg-white pl-7 pr-2 text-xs text-[#323338]"
                  />
                </div>
                {task.dueDate && (
                  <button
                    type="button"
                    onClick={() => void updateTask({ id: task.id, dueDate: null })}
                    className="rounded border border-[#c3c6d4] bg-white px-2 h-8 text-[11px] text-[#676879] hover:text-[#df2f4a] cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Completion & Admin Verification State */}
          {(task.status === "done" || task.approvalStatus !== "none") && (
            <div className="rounded-lg border border-[#d0d4e4] bg-[#fafbfc] p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#323338]">
                  Completion Verification
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    task.approvalStatus === "approved"
                      ? "bg-[#00c875]/15 text-[#037f4c]"
                      : task.approvalStatus === "changes_requested"
                        ? "bg-red-100 text-red-700"
                        : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {task.approvalStatus === "approved" ? (
                    <>
                      <CheckCircle2 className="h-3 w-3" /> Confirmed by Admin
                    </>
                  ) : task.approvalStatus === "changes_requested" ? (
                    <>
                      <AlertTriangle className="h-3 w-3" /> Changes Requested
                    </>
                  ) : (
                    "Pending Admin Review"
                  )}
                </span>
              </div>
              {task.completedAt && (
                <div className="text-[11px] text-[#676879]">
                  Marked Done {formatRelativeTimestamp(task.completedAt)}
                </div>
              )}
              {task.approvalNote && (
                <div className="rounded bg-white border border-[#e6e9ef] px-2.5 py-1.5 text-[11.5px] text-[#323338]">
                  Admin note: {task.approvalNote}
                </div>
              )}
              {isAdmin && (
                <div className="space-y-2 pt-1 border-t border-[#e6e9ef]">
                  <input
                    value={approvalNote}
                    onChange={(e) => setApprovalNote(e.target.value)}
                    placeholder="Optional admin feedback or revision note..."
                    className="h-8 w-full rounded border border-[#c3c6d4] bg-white px-2.5 text-xs focus:border-[#0073ea] focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={reviewing}
                      onClick={async () => {
                        setReviewing(true);
                        await reviewTaskApproval({
                          taskId: task.id,
                          action: "confirm",
                          note: approvalNote.trim(),
                        });
                        setApprovalNote("");
                        setReviewing(false);
                      }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Confirm Done
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={reviewing}
                      onClick={async () => {
                        setReviewing(true);
                        await reviewTaskApproval({
                          taskId: task.id,
                          action: "request_changes",
                          note: approvalNote.trim() || "Please review feedback and revise.",
                        });
                        setApprovalNote("");
                        setReviewing(false);
                      }}
                    >
                      Request Changes
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={reviewing}
                      onClick={async () => {
                        setReviewing(true);
                        await reviewTaskApproval({
                          taskId: task.id,
                          action: "reopen",
                          note: approvalNote.trim(),
                        });
                        setApprovalNote("");
                        setReviewing(false);
                      }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reopen
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-[#323338] mb-1.5">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onBlur={() => void handleSaveDescription()}
              placeholder="Add execution details, acceptance criteria, or links..."
              className="w-full rounded-lg border border-[#c3c6d4] bg-white p-2.5 text-[13px] text-[#323338] placeholder:text-[#9699a6] focus:border-[#0073ea] focus:outline-none"
            />
          </div>

          {/* Attachments */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#323338]">
                <Paperclip className="h-3.5 w-3.5 text-[#676879]" />
                Files ({taskAttachments.length})
              </span>
              <label className="inline-flex items-center gap-1 rounded-[4px] border border-[#c3c6d4] bg-white px-2.5 py-1 text-xs font-medium text-[#323338] hover:bg-[#f5f6f8] cursor-pointer">
                <span>{uploading ? "Uploading..." : "+ Upload file"}</span>
                <input
                  type="file"
                  onChange={handleFileUpload}
                  disabled={uploading}
                  className="hidden"
                />
              </label>
            </div>
            {taskAttachments.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#d0d4e4] p-3 text-center text-xs text-[#9699a6]">
                No files attached yet.
              </div>
            ) : (
              <div className="space-y-1.5">
                {taskAttachments.map((file) => (
                  <div
                    key={file.id}
                    className="flex items-center justify-between rounded-md border border-[#e6e9ef] bg-[#fafbfc] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="h-4 w-4 text-[#0073ea] shrink-0" />
                      <span className="truncate font-medium text-[#323338]">
                        {file.fileName}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={file.filePath}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded p-1 text-[#676879] hover:bg-white hover:text-[#0073ea]"
                        title="Open / Download"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => void deleteAttachment(file.id)}
                        className="rounded p-1 text-[#676879] hover:bg-white hover:text-[#df2f4a] cursor-pointer"
                        title="Remove file"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Comments & Activity Tabs */}
          <div>
            <div className="flex border-b border-[#e6e9ef] mb-3">
              <button
                type="button"
                onClick={() => setActiveTab("updates")}
                className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold cursor-pointer ${
                  activeTab === "updates"
                    ? "border-b-2 border-[#0073ea] text-[#0073ea]"
                    : "text-[#676879] hover:text-[#323338]"
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Updates ({taskComments.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("activity")}
                className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold cursor-pointer ${
                  activeTab === "activity"
                    ? "border-b-2 border-[#0073ea] text-[#0073ea]"
                    : "text-[#676879] hover:text-[#323338]"
                }`}
              >
                <History className="h-3.5 w-3.5" />
                Activity Log ({taskActivities.length})
              </button>
            </div>

            {activeTab === "updates" ? (
              <div className="space-y-3">
                <form onSubmit={handleCommentSubmit} className="space-y-2">
                  <textarea
                    rows={2}
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder="Write an update or @mention a teammate..."
                    className="w-full rounded-lg border border-[#c3c6d4] p-2.5 text-xs text-[#323338] focus:border-[#0073ea] focus:outline-none"
                  />
                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      disabled={!commentBody.trim()}
                    >
                      <Send className="h-3 w-3" />
                      Post Update
                    </Button>
                  </div>
                </form>

                <div className="space-y-2.5">
                  {taskComments.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#9699a6]">
                      No updates yet. Post the first update above.
                    </p>
                  ) : (
                    taskComments.map((comment) => {
                      const author = profileMap.get(comment.authorId);
                      return (
                        <div
                          key={comment.id}
                          className="rounded-lg border border-[#e6e9ef] bg-[#fafbfc] p-3"
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            <div className="flex items-center gap-2">
                              <Avatar
                                name={author?.fullName ?? "Team"}
                                color={author?.avatarColor}
                                size="xs"
                              />
                              <span className="text-xs font-semibold text-[#323338]">
                                {author?.fullName ?? "Team Member"}
                              </span>
                            </div>
                            <span className="text-[10.5px] text-[#9699a6]">
                              {formatRelativeTimestamp(comment.createdAt)}
                            </span>
                          </div>
                          <p className="text-xs text-[#323338] whitespace-pre-wrap leading-relaxed">
                            {comment.body}
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {taskActivities.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#9699a6]">
                    No field changes recorded yet.
                  </p>
                ) : (
                  taskActivities.map((act) => (
                    <div
                      key={act.id}
                      className="flex items-start justify-between gap-2 rounded border border-[#e6e9ef] px-3 py-2 text-xs"
                    >
                      <span className="text-[#323338]">{act.summary}</span>
                      <span className="text-[10.5px] text-[#9699a6] shrink-0">
                        {formatRelativeTimestamp(act.createdAt)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
