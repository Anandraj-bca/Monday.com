"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BarChart2,
  CheckSquare,
  FolderKanban,
  Search,
  User,
  X,
} from "lucide-react";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { STATUS_MAP } from "@/config/statuses";
import { Avatar } from "@/components/ui/avatar";
import { getBoardHref, getBoardHrefById } from "@/lib/utils/slugs";

export function GlobalSearchModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { state } = useWorkspaceStore();
  const router = useRouter();
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  const results = useMemo(() => {
    if (!state) return { boards: [], tasks: [], members: [] };
    const q = query.trim().toLowerCase();
    const boards = state.boards
      .filter((b) => !q || b.name.toLowerCase().includes(q))
      .slice(0, 5);
    const tasks = state.tasks
      .filter(
        (t) =>
          !q ||
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q),
      )
      .slice(0, 8);
    const members = state.profiles
      .filter(
        (p) =>
          !q ||
          p.fullName.toLowerCase().includes(q) ||
          p.email.toLowerCase().includes(q) ||
          p.department.toLowerCase().includes(q),
      )
      .slice(0, 5);
    return { boards, tasks, members };
  }, [state, query]);

  if (!open) return null;

  const boardMap = new Map(state?.boards.map((b) => [b.id, b.name]) ?? []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#323338]/35 pt-16 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Global search"
        className="w-full max-w-xl rounded-[10px] border border-[#d0d4e4] bg-white shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-2.5 border-b border-[#e6e9ef] px-4 py-3">
          <Search className="h-4 w-4 text-[#676879]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tasks, boards, or Vimi Magic employees..."
            className="flex-1 text-sm text-[#323338] placeholder:text-[#9699a6] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#676879] hover:bg-[#f5f6f8] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[420px] overflow-y-auto p-3 space-y-4">
          {results.boards.length > 0 && (
            <div>
              <div className="px-2 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#676879]">
                Boards
              </div>
              <div className="space-y-0.5">
                {results.boards.map((board) => (
                  <button
                    key={board.id}
                    type="button"
                    onClick={() => {
                      router.push(getBoardHref(board, state?.boards ?? []));
                      onClose();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] hover:bg-[#eef5ff] cursor-pointer"
                  >
                    <FolderKanban className="h-4 w-4 text-[#0073ea]" />
                    <span className="font-medium text-[#323338]">{board.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.tasks.length > 0 && (
            <div>
              <div className="px-2 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#676879]">
                Tasks
              </div>
              <div className="space-y-0.5">
                {results.tasks.map((task) => {
                  const status = STATUS_MAP[task.status];
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => {
                        router.push(
                          getBoardHrefById(
                            task.boardId,
                            state?.boards ?? [],
                            task.id,
                            state?.tasks ?? [],
                          ),
                        );
                        onClose();
                      }}
                      className="flex w-full items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] hover:bg-[#eef5ff] cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CheckSquare className="h-4 w-4 text-[#676879] shrink-0" />
                        <div className="truncate">
                          <span className="font-medium text-[#323338]">
                            {task.title}
                          </span>
                          <span className="ml-2 text-xs text-[#676879]">
                            in {boardMap.get(task.boardId) ?? "Board"}
                          </span>
                        </div>
                      </div>
                      <span
                        className="rounded px-2 py-0.5 text-[11px] font-medium text-white shrink-0"
                        style={{ backgroundColor: status.bg }}
                      >
                        {status.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {results.members.length > 0 && (
            <div>
              <div className="px-2 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#676879]">
                Team Members
              </div>
              <div className="space-y-0.5">
                {results.members.map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => {
                      router.push(`/team?member=${member.id}`);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] hover:bg-[#eef5ff] cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <Avatar name={member.fullName} color={member.avatarColor} size="sm" />
                      <div>
                        <div className="font-medium text-[#323338]">
                          {member.fullName}
                        </div>
                        <div className="text-[11px] text-[#676879]">
                          {member.designation} · {member.department}
                        </div>
                      </div>
                    </div>
                    <User className="h-3.5 w-3.5 text-[#9699a6]" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.boards.length === 0 &&
            results.tasks.length === 0 &&
            results.members.length === 0 && (
              <div className="py-8 text-center text-xs text-[#676879]">
                No boards, tasks, or team members matched &ldquo;{query}&rdquo;.
              </div>
            )}
        </div>

        <div className="flex items-center justify-between border-t border-[#e6e9ef] bg-[#fafbfc] px-4 py-2 text-[11px] text-[#676879]">
          <button
            type="button"
            onClick={() => {
              router.push("/dashboard");
              onClose();
            }}
            className="inline-flex items-center gap-1 hover:text-[#0073ea] cursor-pointer"
          >
            <BarChart2 className="h-3.5 w-3.5" />
            Jump to Dashboard & Reporting
          </button>
          <span>Press Esc to close</span>
        </div>
      </div>
    </div>
  );
}
