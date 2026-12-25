"use client";

import React, { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { GlobalHeader } from "./GlobalHeader";
import { LeftNavRail } from "./LeftNavRail";
import { WorkspaceSidebar } from "./WorkspaceSidebar";
import { GlobalSearchModal } from "./GlobalSearchModal";
import { InviteMemberModal } from "@/components/team/InviteMemberModal";
import {
  AiAssistantPanel,
  FloatingAiPill,
} from "@/components/ai-assistant/AiAssistantPanel";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { LoadingWorkspaceSkeleton } from "@/components/common/States";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { GROUP_COLORS } from "@/config/statuses";
import { findBoardBySlugOrId, getBoardHref } from "@/lib/utils/slugs";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { state, loading, createBoard } = useWorkspaceStore();
  const pathname = usePathname();
  const router = useRouter();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [newBoardOpen, setNewBoardOpen] = useState(false);
  const [newBoardName, setNewBoardName] = useState("");
  const [newBoardColor, setNewBoardColor] = useState("#0073ea");
  const [activeInfoModal, setActiveInfoModal] = useState<"help" | null>(null);

  const routeBoardSegment = pathname.startsWith("/boards/")
    ? pathname.split("/")[2]
    : null;
  const activeBoardId = routeBoardSegment
    ? (findBoardBySlugOrId(state?.boards ?? [], routeBoardSegment)?.id ??
        state?.boards[0]?.id)
    : state?.boards[0]?.id;

  if (loading && !state) {
    return <LoadingWorkspaceSkeleton />;
  }

  const handleCreateBoard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBoardName.trim()) return;
    const id = await createBoard({
      name: newBoardName.trim(),
      color: newBoardColor,
    });
    setNewBoardName("");
    setNewBoardOpen(false);
    if (id) {
      const created = state?.boards.find((b) => b.id === id);
      if (created && state) {
        router.push(getBoardHref(created, state.boards));
      } else {
        const nextBoards = [
          ...(state?.boards ?? []),
          { id, name: newBoardName.trim() },
        ];
        router.push(getBoardHref({ id, name: newBoardName.trim() }, nextBoards));
      }
    }
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#eceff8]">
      <GlobalHeader
        onOpenSearch={() => setSearchOpen(true)}
        onOpenInvite={() => setInviteOpen(true)}
        onOpenHelp={() => setActiveInfoModal("help")}
        onToggleMobileSidebar={() => setMobileSidebarOpen((prev) => !prev)}
      />

      <div className="flex flex-1 min-h-0 px-0 md:pr-2 pb-0 md:pb-2 gap-1.5">
        <LeftNavRail />

        <WorkspaceSidebar
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          onOpenNewBoard={() => setNewBoardOpen(true)}
        />

        <main className="flex-1 min-w-0 overflow-hidden rounded-[10px] border border-[#d0d4e4] bg-white flex flex-col">
          {children}
        </main>
      </div>

      {/* Persistent Global Overlays & Modals */}
      <FloatingAiPill />
      <AiAssistantPanel activeBoardId={activeBoardId} />
      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      <InviteMemberModal open={inviteOpen} onClose={() => setInviteOpen(false)} />

      {/* Create Board Modal */}
      <Modal
        open={newBoardOpen}
        onClose={() => setNewBoardOpen(false)}
        title="Create New Board"
        description="New boards automatically include To-Do, In Progress, and Completed groups."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateBoard} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Board Name
            </label>
            <Input
              autoFocus
              required
              placeholder="e.g. Q2 Product Launch"
              value={newBoardName}
              onChange={(e) => setNewBoardName(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1.5">
              Accent Color
            </label>
            <div className="flex items-center gap-2">
              {GROUP_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setNewBoardColor(color)}
                  className={`h-6 w-6 rounded-full cursor-pointer transition-transform ${
                    newBoardColor === color
                      ? "ring-2 ring-offset-2 ring-[#323338] scale-110"
                      : ""
                  }`}
                  style={{ backgroundColor: color }}
                  aria-label={`Select color ${color}`}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setNewBoardOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Create Board
            </Button>
          </div>
        </form>
      </Modal>

      {/* Help Modal */}
      <Modal
        open={activeInfoModal === "help"}
        onClose={() => setActiveInfoModal(null)}
        title="Vimi Workspace Quick Guide"
        description="Plan. Manage. Deliver. — Keyboard shortcuts & board tips."
      >
        <div className="space-y-2.5 text-xs text-[#323338]">
          <div className="flex justify-between rounded bg-[#f5f6f8] px-3 py-2">
            <span>Global search across tasks, boards & team</span>
            <kbd className="rounded bg-white px-1.5 py-0.5 font-mono border border-[#d0d4e4]">
              Ctrl + K
            </kbd>
          </div>
          <div className="flex justify-between rounded bg-[#f5f6f8] px-3 py-2">
            <span>Inline edit task title</span>
            <span className="text-[#676879]">Click title cell in table</span>
          </div>
          <div className="flex justify-between rounded bg-[#f5f6f8] px-3 py-2">
            <span>Open Task Detail Drawer & comments</span>
            <span className="text-[#676879]">Click 💬+ button on any row</span>
          </div>
          <div className="flex justify-between rounded bg-[#f5f6f8] px-3 py-2">
            <span>Update status across Table, Kanban & Dashboard</span>
            <span className="text-[#676879]">Click colored status cell or drag Kanban card</span>
          </div>
        </div>
      </Modal>
    </div>
  );
}
