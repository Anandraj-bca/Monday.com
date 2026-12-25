"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bot,
  ChevronDown,
  Link2,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Plug,
  Plus,
  Sparkles,
  Star,
  Trash2,
  UserPlus,
  Zap,
} from "lucide-react";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { useToast } from "@/hooks/useToast";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { STATUS_MAP } from "@/config/statuses";
import type { Board, BoardViewMode, TaskStatus } from "@/types/domain";
import { formatRelativeTimestamp } from "@/lib/utils/dates";
import { getBoardHref } from "@/lib/utils/slugs";

export function BoardHeader({
  board,
  activeView,
  onChangeView,
  onOpenInvite,
  onOpenNewGroup,
}: {
  board: Board;
  activeView: BoardViewMode;
  onChangeView: (view: BoardViewMode) => void;
  onOpenInvite: () => void;
  onOpenNewGroup: () => void;
}) {
  const {
    state,
    currentUser,
    updateBoard,
    deleteBoard,
    toggleAutomation,
    createAutomation,
    openAiWithPrompt,
  } = useWorkspaceStore();
  const isAdmin =
    currentUser?.role === "admin" || currentUser?.role === "super_admin";
  const { toast } = useToast();
  const router = useRouter();

  const [menuOpen, setMenuOpen] = useState(false);
  const [addViewOpen, setAddViewOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [boardNameInput, setBoardNameInput] = useState(board.name);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [automationsOpen, setAutomationsOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [integrationsOpen, setIntegrationsOpen] = useState(false);
  const [newAutoStatus, setNewAutoStatus] = useState<TaskStatus>("done");
  const [newAutoGroup, setNewAutoGroup] = useState("Completed");

  const boardAutomations = (state?.automations ?? []).filter(
    (a) => a.boardId === board.id,
  );
  const boardActivities = (state?.activities ?? []).filter(
    (a) => a.boardId === board.id,
  );
  const boardGroups = (state?.groups ?? []).filter(
    (g) => g.boardId === board.id,
  );
  const activeMembers = (state?.profiles ?? []).filter((p) => p.isActive);

  const handleRename = async () => {
    if (boardNameInput.trim() && boardNameInput.trim() !== board.name) {
      await updateBoard({ id: board.id, name: boardNameInput.trim() });
    }
    setRenaming(false);
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast({
        title: "Board link copied",
        description: "Share this internal URL with any Vimi Magic teammate.",
        variant: "success",
      });
    } catch {
      toast({
        title: "Board URL",
        description: window.location.href,
        variant: "info",
      });
    }
  };

  return (
    <div className="border-b border-[#e6e9ef] px-4 sm:px-6 pt-3.5 bg-white">
      {/* Top Board Title & Utility Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex items-center gap-2 min-w-0">
          {renaming ? (
            <Input
              autoFocus
              value={boardNameInput}
              onChange={(e) => setBoardNameInput(e.target.value)}
              onBlur={() => void handleRename()}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleRename();
                if (e.key === "Escape") {
                  setBoardNameInput(board.name);
                  setRenaming(false);
                }
              }}
              className="h-8 w-56 text-[18px] font-semibold"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                if (isAdmin) setMenuOpen((prev) => !prev);
              }}
              className={`flex items-center gap-1.5 rounded px-1.5 py-0.5 min-w-0 ${
                isAdmin ? "hover:bg-[#f5f6f8] cursor-pointer" : "cursor-default"
              }`}
            >
              <h1 className="text-[20px] sm:text-[22px] font-semibold tracking-tight text-[#323338] truncate">
                {board.name}
              </h1>
              {isAdmin && <ChevronDown className="h-4 w-4 text-[#676879] shrink-0" />}
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              void updateBoard({ id: board.id, isFavorite: !board.isFavorite })
            }
            className="rounded p-1 hover:bg-[#f5f6f8] cursor-pointer"
            title={board.isFavorite ? "Remove from favorites" : "Add to favorites"}
            aria-label="Favorite board"
          >
            <Star
              className={`h-4 w-4 ${
                board.isFavorite
                  ? "fill-[#fdab3d] text-[#fdab3d]"
                  : "text-[#9699a6]"
              }`}
            />
          </button>

          {menuOpen && isAdmin && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setMenuOpen(false)}
              />
              <div className="absolute left-0 top-9 z-40 w-48 rounded-lg border border-[#d0d4e4] bg-white py-1 shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    setBoardNameInput(board.name);
                    setRenaming(true);
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5 text-[#676879]" />
                  Rename board
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenNewGroup();
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 text-[#676879]" />
                  Add new group
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDelete(true);
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-[#df2f4a] hover:bg-[#fff0f2] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete board
                </button>
              </div>
            </>
          )}
        </div>

        {/* Right Board Actions matching Screenshots 2 & 3 */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              openAiWithPrompt(
                `Summarize progress, blockers, and overdue items on board "${board.name}".`,
              )
            }
            className="hidden lg:inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 text-[12.5px] font-medium text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#676879]" />
            <span>AI suggestions</span>
            <span className="rounded border border-[#0073ea]/40 bg-[#eef5ff] px-1.5 py-0 text-[10px] font-semibold text-[#0073ea]">
              New
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIntegrationsOpen(true)}
            className="hidden md:inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 text-[12.5px] font-medium text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
          >
            <Plug className="h-3.5 w-3.5 text-[#676879]" />
            <span>Integrate</span>
          </button>

          <button
            type="button"
            onClick={() => setAutomationsOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 text-[12.5px] font-medium text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
          >
            <Zap className="h-3.5 w-3.5 text-[#676879]" />
            <span className="hidden sm:inline">Automate</span>
          </button>

          <button
            type="button"
            onClick={() =>
              openAiWithPrompt(
                `Identify workload hotspots and stuck tasks on "${board.name}".`,
              )
            }
            className="relative hidden sm:inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 text-[12.5px] font-medium text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
          >
            <Bot className="h-3.5 w-3.5 text-[#676879]" />
            <span>Agents</span>
            <span className="h-1.5 w-1.5 rounded-full bg-[#0073ea]" />
          </button>

          <button
            type="button"
            onClick={() => setActivityOpen(true)}
            className="rounded-[4px] p-1.5 text-[#676879] hover:bg-[#f5f6f8] hover:text-[#323338] cursor-pointer"
            title="Board activity & updates"
            aria-label="Board activity"
          >
            <MessageCircle className="h-4 w-4" />
          </button>

          <div className="hidden sm:flex items-center -space-x-1.5 mx-1">
            {activeMembers.slice(0, 3).map((m) => (
              <Avatar
                key={m.id}
                name={m.fullName}
                color={m.avatarColor}
                size="sm"
              />
            ))}
          </div>

          <div className="inline-flex items-center rounded-[4px] border border-[#c3c6d4] bg-white overflow-hidden">
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenInvite}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[12.5px] font-medium text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5 text-[#676879]" />
                <span>Invite / {activeMembers.length}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              className={`${
                isAdmin ? "border-l border-[#c3c6d4] " : ""
              }px-2 py-1 text-[#676879] hover:bg-[#f5f6f8] hover:text-[#323338] cursor-pointer`}
              title="Copy board share link"
              aria-label="Copy board share link"
            >
              <Link2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="rounded-[4px] p-1.5 text-[#676879] hover:bg-[#f5f6f8] cursor-pointer"
            aria-label="Board options"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Board View Tabs (Main table | Kanban | +) */}
      <div className="mt-2.5 flex items-center gap-1">
        <button
          type="button"
          onClick={() => onChangeView("table")}
          className={`relative flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
            activeView === "table"
              ? "text-[#323338] border-b-2 border-[#0073ea]"
              : "text-[#676879] hover:text-[#323338] hover:bg-[#f5f6f8] rounded-t"
          }`}
        >
          <span>Main table</span>
          {activeView === "table" && (
            <MoreHorizontal className="h-3.5 w-3.5 text-[#676879]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => onChangeView("kanban")}
          className={`flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
            activeView === "kanban"
              ? "text-[#323338] border-b-2 border-[#0073ea]"
              : "text-[#676879] hover:text-[#323338] hover:bg-[#f5f6f8] rounded-t"
          }`}
        >
          <span>Kanban</span>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setAddViewOpen((prev) => !prev)}
            className="flex h-7 w-7 items-center justify-center rounded text-[#676879] hover:bg-[#f5f6f8] hover:text-[#323338] cursor-pointer"
            title="Add View"
            aria-label="Add View"
          >
            <Plus className="h-4 w-4" />
          </button>
          {addViewOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setAddViewOpen(false)}
              />
              <div className="absolute left-0 top-8 z-40 w-44 rounded-lg border border-[#d0d4e4] bg-white py-1 shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    onChangeView("table");
                    setAddViewOpen(false);
                  }}
                  className="block w-full px-3 py-1.5 text-left text-xs text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
                >
                  Main Table
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeView("kanban");
                    setAddViewOpen(false);
                  }}
                  className="block w-full px-3 py-1.5 text-left text-xs text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
                >
                  Kanban Board
                </button>
                <button
                  type="button"
                  onClick={() => {
                    router.push("/dashboard");
                    setAddViewOpen(false);
                  }}
                  className="block w-full px-3 py-1.5 text-left text-xs text-[#0073ea] hover:bg-[#eef5ff] cursor-pointer"
                >
                  Open Dashboard View →
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Automations Modal */}
      <Modal
        open={automationsOpen}
        onClose={() => setAutomationsOpen(false)}
        title={`Automations — ${board.name}`}
        description="Automate repetitive status handoffs and owner alerts."
      >
        <div className="space-y-4">
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {boardAutomations.map((auto) => (
              <div
                key={auto.id}
                className="flex items-center justify-between rounded-lg border border-[#e6e9ef] px-3 py-2.5"
              >
                <span className="text-xs font-medium text-[#323338]">
                  {auto.name}
                </span>
                <button
                  type="button"
                  onClick={() => void toggleAutomation(auto.id, !auto.isEnabled)}
                  className={`rounded-full px-3 py-0.5 text-[11px] font-semibold cursor-pointer ${
                    auto.isEnabled
                      ? "bg-[#00c875]/15 text-[#037f4c]"
                      : "bg-[#f5f6f8] text-[#676879]"
                  }`}
                >
                  {auto.isEnabled ? "On" : "Off"}
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await createAutomation({
                boardId: board.id,
                name: `When status changes to ${STATUS_MAP[newAutoStatus].label}, move item to ${newAutoGroup}`,
                triggerType: "status_changed",
                triggerStatus: newAutoStatus,
                actionType: "move_to_group",
                targetGroupTitle: newAutoGroup,
              });
            }}
            className="rounded-lg border border-[#e6e9ef] bg-[#fafbfc] p-3 space-y-2.5"
          >
            <div className="text-xs font-semibold text-[#323338]">
              Add Status Automation Recipe
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span>When status is</span>
              <select
                value={newAutoStatus}
                onChange={(e) => setNewAutoStatus(e.target.value as TaskStatus)}
                className="h-7 rounded border border-[#c3c6d4] bg-white px-2 text-xs"
              >
                {Object.values(STATUS_MAP).map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              <span>move to</span>
              <select
                value={newAutoGroup}
                onChange={(e) => setNewAutoGroup(e.target.value)}
                className="h-7 rounded border border-[#c3c6d4] bg-white px-2 text-xs"
              >
                {boardGroups.map((g) => (
                  <option key={g.id} value={g.title}>
                    {g.title}
                  </option>
                ))}
              </select>
              <Button type="submit" variant="primary" size="sm">
                Add Rule
              </Button>
            </div>
          </form>
        </div>
      </Modal>

      {/* Activity Feed Modal */}
      <Modal
        open={activityOpen}
        onClose={() => setActivityOpen(false)}
        title={`Board Activity — ${board.name}`}
        description="Chronological log of task updates, assignments, and comments."
      >
        <div className="max-h-80 overflow-y-auto divide-y divide-[#e6e9ef]">
          {boardActivities.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#676879]">
              No activity recorded on this board yet.
            </p>
          ) : (
            boardActivities.slice(0, 25).map((act) => (
              <div key={act.id} className="py-2.5 flex justify-between gap-3 text-xs">
                <span className="text-[#323338]">{act.summary}</span>
                <span className="text-[11px] text-[#9699a6] shrink-0">
                  {formatRelativeTimestamp(act.createdAt)}
                </span>
              </div>
            ))
          )}
        </div>
      </Modal>

      {/* Integrations Modal */}
      <Modal
        open={integrationsOpen}
        onClose={() => setIntegrationsOpen(false)}
        title="Board Integrations"
        description="Internal workspace synchronization for Vimi Magic."
      >
        <div className="space-y-3 text-xs">
          <div className="rounded-lg border border-[#e6e9ef] p-3">
            <div className="font-semibold text-[#323338]">
              Supabase Realtime Sync
            </div>
            <p className="mt-1 text-[#676879]">
              Board tasks, statuses, comments, and notifications synchronize automatically across Main Table, Kanban, and Dashboard.
            </p>
          </div>
          <div className="rounded-lg border border-[#e6e9ef] p-3 bg-[#fafbfc]">
            <div className="font-semibold text-[#323338]">
              External SaaS Connectors (Slack / Email / Calendar)
            </div>
            <p className="mt-1 text-[#676879]">
              External third-party webhooks are intentionally scoped out for this internal v1 release.
            </p>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete Board"
        message={`Delete "${board.name}" and all its groups and tasks?`}
        onConfirm={async () => {
          const remainingBoards = (state?.boards ?? []).filter(
            (b) => b.id !== board.id,
          );
          const fallback = remainingBoards[0];
          await deleteBoard(board.id);
          router.push(
            fallback ? getBoardHref(fallback, remainingBoards) : "/workspace",
          );
        }}
      />
    </div>
  );
}
