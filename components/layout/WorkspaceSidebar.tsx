"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart2,
  BookOpen,
  CalendarCheck2,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  Home,
  Mic,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Table2,
  Trash2,
  Users,
} from "lucide-react";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { ConfirmDialog } from "@/components/ui/modal";
import { VimiLogoMark } from "@/components/common/VimiLogo";
import { cn } from "@/lib/utils/cn";
import { getBoardHref, getBoardSlug } from "@/lib/utils/slugs";

export function WorkspaceSidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onOpenNewBoard,
}: {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenNewBoard: () => void;
}) {
  const { state, currentUser, updateBoard, deleteBoard } = useWorkspaceStore();
  const isSuperAdmin = currentUser?.role === "super_admin";
  const isAdmin = isSuperAdmin || currentUser?.role === "admin";
  const pathname = usePathname();
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [boardQuery, setBoardQuery] = useState("");
  const [menuBoardId, setMenuBoardId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const boards = useMemo(() => {
    const list = state?.boards ?? [];
    const q = boardQuery.trim().toLowerCase();
    return q ? list.filter((b) => b.name.toLowerCase().includes(q)) : list;
  }, [state?.boards, boardQuery]);

  const handleRenameSubmit = async (id: string) => {
    if (renameValue.trim()) {
      await updateBoard({ id, name: renameValue.trim() });
    }
    setRenamingId(null);
  };

  const navLinkClass = (active: boolean) =>
    cn(
      "flex items-center gap-2.5 rounded-[6px] px-2.5 py-1.5 text-[13px] transition-colors",
      active
        ? "bg-[#cce5ff]/80 font-medium text-[#323338]"
        : "text-[#323338] hover:bg-[#f5f6f8]",
    );

  const sidebarContent = (
    <div className="flex h-full w-[244px] flex-col rounded-tl-[10px] rounded-bl-[10px] border border-[#d0d4e4] bg-white overflow-hidden">
      {/* Sidebar Top Header */}
      <div className="flex items-center justify-between px-3 pt-3 pb-2">
        <span className="text-[13px] font-medium text-[#676879]">
          Workspace
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setSearchOpen((prev) => !prev)}
            className="rounded p-1 text-[#676879] hover:bg-[#f5f6f8] hover:text-[#323338] cursor-pointer"
            title="Filter workspace boards"
            aria-label="Filter workspace boards"
          >
            <Search className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden md:inline-flex rounded p-1 text-[#676879] hover:bg-[#f5f6f8] hover:text-[#323338] cursor-pointer"
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
          >
            <ChevronsLeft className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Workspace Selector + Quick Add */}
      <div className="flex items-center gap-1.5 px-3 pb-2.5">
        <Link
          href="/workspace"
          onClick={onCloseMobile}
          className="flex flex-1 items-center justify-between rounded-[6px] border border-[#d0d4e4] bg-white px-2 py-1.5 text-[13px] font-semibold text-[#323338] hover:bg-[#f5f6f8] min-w-0"
        >
          <span className="flex items-center gap-2 min-w-0">
            <VimiLogoMark className="h-5 w-5" />
            <span className="truncate">
              {state?.workspace.name ?? "Main workspace"}
            </span>
          </span>
          <ChevronDown className="h-3.5 w-3.5 text-[#676879] shrink-0" />
        </Link>
        {isAdmin && (
          <button
            type="button"
            onClick={onOpenNewBoard}
            className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#d0d4e4] bg-white text-[#323338] hover:bg-[#eef5ff] hover:border-[#0073ea] hover:text-[#0073ea] cursor-pointer shrink-0"
            title="Create new board"
            aria-label="Create new board"
          >
            <Plus className="h-4 w-4" />
          </button>
        )}
      </div>

      {searchOpen && (
        <div className="px-3 pb-2">
          <input
            autoFocus
            value={boardQuery}
            onChange={(e) => setBoardQuery(e.target.value)}
            placeholder="Search boards..."
            className="h-7 w-full rounded-[4px] border border-[#0073ea] bg-white px-2 text-xs text-[#323338] focus:outline-none"
          />
        </div>
      )}

      {/* Main Workspace Links */}
      <div className="flex-1 overflow-y-auto px-2.5 space-y-4">
        <div className="space-y-0.5">
          {isSuperAdmin && (
            <Link
              href="/super-admin"
              onClick={onCloseMobile}
              className={navLinkClass(pathname.startsWith("/super-admin"))}
            >
              <ShieldCheck className="h-4 w-4 text-[#091f3e] shrink-0" />
              <span className="font-semibold">Super Admin</span>
            </Link>
          )}
          {isAdmin && (
            <Link
              href="/admin"
              onClick={onCloseMobile}
              className={navLinkClass(pathname === "/admin")}
            >
              <ShieldCheck className="h-4 w-4 text-[#0073ea] shrink-0" />
              <span>Admin Panel</span>
            </Link>
          )}
          <Link
            href="/workspace"
            onClick={onCloseMobile}
            className={navLinkClass(pathname === "/workspace")}
          >
            <Home className="h-4 w-4 text-[#676879] shrink-0" />
            <span>Workspace Home</span>
          </Link>
          <Link
            href="/my-work"
            onClick={onCloseMobile}
            className={navLinkClass(pathname.startsWith("/my-work"))}
          >
            <CalendarCheck2 className="h-4 w-4 text-[#676879] shrink-0" />
            <span>My Work</span>
          </Link>
          <Link
            href="/meetings"
            onClick={onCloseMobile}
            className={navLinkClass(pathname.startsWith("/meetings"))}
          >
            <Mic className="h-4 w-4 text-[#0073ea] shrink-0" />
            <span>Meeting Intelligence</span>
          </Link>
          {isAdmin && (
            <Link
              href="/admin/employees"
              onClick={onCloseMobile}
              className={navLinkClass(
                pathname.startsWith("/admin/employees") || pathname.startsWith("/team"),
              )}
            >
              <Users className="h-4 w-4 text-[#676879] shrink-0" />
              <span>Team Directory</span>
            </Link>
          )}
        </div>

        {/* Content Section */}
        <div>
          <div className="flex items-center justify-between px-2 pb-1.5">
            <span className="text-[12px] font-semibold text-[#323338]">
              Content
            </span>
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenNewBoard}
                className="rounded p-0.5 text-[#676879] hover:bg-[#f5f6f8] hover:text-[#323338] cursor-pointer"
                title="Add board"
                aria-label="Add board"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="space-y-0.5">
            {boards.map((board) => {
              const boardHref = getBoardHref(board, state?.boards ?? boards);
              const boardSlug = getBoardSlug(board, state?.boards ?? boards);
              const isActive =
                pathname === boardHref ||
                pathname === `/boards/${board.id}` ||
                pathname === `/boards/${boardSlug}`;
              return (
                <div
                  key={board.id}
                  className={cn(
                    "group relative flex items-center justify-between rounded-[6px] px-2.5 py-1.5 text-[13px] transition-colors",
                    isActive
                      ? "bg-[#cce5ff]/85 font-medium text-[#323338]"
                      : "text-[#323338] hover:bg-[#f5f6f8]",
                  )}
                >
                  {renamingId === board.id ? (
                    <input
                      autoFocus
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onBlur={() => void handleRenameSubmit(board.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void handleRenameSubmit(board.id);
                        if (e.key === "Escape") setRenamingId(null);
                      }}
                      className="h-6 w-full rounded border border-[#0073ea] bg-white px-1.5 text-xs focus:outline-none"
                    />
                  ) : (
                    <>
                      <Link
                        href={boardHref}
                        onClick={onCloseMobile}
                        className="flex flex-1 items-center gap-2.5 min-w-0"
                      >
                        <Table2
                          className="h-4 w-4 shrink-0"
                          style={{ color: isActive ? "#0073ea" : "#676879" }}
                        />
                        <span className="truncate">{board.name}</span>
                      </Link>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() =>
                            setMenuBoardId(menuBoardId === board.id ? null : board.id)
                          }
                          className="opacity-0 group-hover:opacity-100 rounded p-0.5 text-[#676879] hover:bg-white cursor-pointer"
                          aria-label={`Board menu for ${board.name}`}
                        >
                          <MoreHorizontal className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </>
                  )}

                  {menuBoardId === board.id && (
                    <div className="absolute right-1 top-8 z-40 w-40 rounded-lg border border-[#d0d4e4] bg-white py-1 shadow-lg">
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(board.id);
                          setRenameValue(board.name);
                          setMenuBoardId(null);
                        }}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5 text-[#676879]" />
                        Rename board
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void updateBoard({
                            id: board.id,
                            isFavorite: !board.isFavorite,
                          });
                          setMenuBoardId(null);
                        }}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-[#323338] hover:bg-[#f5f6f8] cursor-pointer"
                      >
                        <Star className="h-3.5 w-3.5 text-[#fdab3d]" />
                        {board.isFavorite ? "Remove favorite" : "Add to favorites"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteTargetId(board.id);
                          setMenuBoardId(null);
                        }}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-[#df2f4a] hover:bg-[#fff0f2] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete board
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            <Link
              href="/dashboard"
              onClick={onCloseMobile}
              className={navLinkClass(pathname.startsWith("/dashboard"))}
            >
              <BarChart2
                className={cn(
                  "h-4 w-4 shrink-0",
                  pathname.startsWith("/dashboard")
                    ? "text-[#0073ea]"
                    : "text-[#676879]",
                )}
              />
              <span className="truncate">Dashboard and reporting</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Bottom Knowledge Files Footer */}
      <div className="border-t border-[#e6e9ef] p-2.5">
        <Link
          href="/knowledge"
          onClick={onCloseMobile}
          className={navLinkClass(pathname.startsWith("/knowledge"))}
        >
          <BookOpen className="h-4 w-4 text-[#676879] shrink-0" />
          <span>Knowledge files</span>
        </Link>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        onClose={() => setDeleteTargetId(null)}
        title="Delete Board"
        message="This will permanently delete this board, its groups, and all tasks inside it."
        onConfirm={async () => {
          if (!deleteTargetId) return;
          const allBoards = state?.boards ?? [];
          const targetBoard = allBoards.find((b) => b.id === deleteTargetId);
          const remaining = allBoards.find((b) => b.id !== deleteTargetId);
          await deleteBoard(deleteTargetId);
          const deletedHref = targetBoard
            ? getBoardHref(targetBoard, allBoards)
            : null;
          if (
            pathname === `/boards/${deleteTargetId}` ||
            (deletedHref && pathname === deletedHref)
          ) {
            router.push(
              remaining
                ? getBoardHref(
                    remaining,
                    allBoards.filter((b) => b.id !== deleteTargetId),
                  )
                : "/workspace",
            );
          }
        }}
      />
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex shrink-0">
        {collapsed ? (
          <div className="flex flex-col items-center py-2 pr-1">
            <button
              type="button"
              onClick={onToggleCollapse}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-[#d0d4e4] bg-white text-[#676879] hover:text-[#0073ea] shadow-xs cursor-pointer"
              title="Expand workspace sidebar"
              aria-label="Expand workspace sidebar"
            >
              <ChevronsRight className="h-4 w-4" />
            </button>
          </div>
        ) : (
          sidebarContent
        )}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 flex bg-[#323338]/40 md:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onCloseMobile();
          }}
        >
          <div className="h-full p-2">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
