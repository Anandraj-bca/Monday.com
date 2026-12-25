"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  CheckCheck,
  HelpCircle,
  Inbox,
  LayoutGrid,
  LogOut,
  Menu,
  Puzzle,
  Search,
  Settings,
  UserPlus,
} from "lucide-react";
import { VimiLogoMark } from "@/components/common/VimiLogo";
import { Avatar } from "@/components/ui/avatar";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { formatRelativeTimestamp } from "@/lib/utils/dates";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function GlobalHeader({
  onOpenSearch,
  onOpenInvite,
  onOpenHelp,
  onToggleMobileSidebar,
}: {
  onOpenSearch: () => void;
  onOpenInvite: () => void;
  onOpenHelp: () => void;
  onToggleMobileSidebar: () => void;
}) {
  const {
    state,
    currentUser,
    unreadNotificationsCount,
    markNotificationRead,
    switchUser,
  } = useWorkspaceStore();
  const router = useRouter();
  const [openMenu, setOpenMenu] = useState<
    "notifications" | "inbox" | "apps" | "switcher" | "profile" | null
  >(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenSearch();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onOpenSearch]);

  const notifications = (state?.notifications ?? []).filter(
    (n) => !currentUser || n.recipientId === currentUser.id,
  );
  const recentComments = (state?.comments ?? []).slice(-5).reverse();
  const profileMap = new Map(state?.profiles.map((p) => [p.id, p]) ?? []);
  const taskMap = new Map(state?.tasks.map((t) => [t.id, t]) ?? []);

  const handleSignOut = async () => {
    if (!isSupabaseConfigured()) return;
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.push("/login");
  };

  return (
    <header className="relative z-30 flex h-12 shrink-0 items-center justify-between gap-2 bg-[#eceff8] px-3 border-b border-[#d0d4e4]/70">
      {/* Left Brand & Org Identity */}
      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onToggleMobileSidebar}
          className="md:hidden rounded p-1.5 text-[#323338] hover:bg-white/70 cursor-pointer"
          aria-label="Toggle workspace navigation"
        >
          <Menu className="h-4 w-4" />
        </button>

        <Link href="/workspace" className="flex items-center gap-2 shrink-0">
          <VimiLogoMark className="h-7 w-7" />
          <span className="hidden sm:inline text-[14px] font-bold tracking-tight text-[#323338]">
            Vimi Magic
          </span>
        </Link>

        <Link
          href="/settings"
          className="hidden lg:inline-flex items-center gap-1.5 rounded-[6px] border border-[#d0d4e4] bg-white/80 px-2.5 py-1 text-[11.5px] font-medium text-[#323338] hover:bg-white transition-colors"
        >
          <span
            className={`h-2 w-2 rounded-full ${
              state?.persistenceMode === "supabase"
                ? "bg-[#00c875]"
                : "bg-[#0073ea]"
            }`}
          />
          <span>
            {state?.persistenceMode === "supabase"
              ? "Supabase Live"
              : "Internal Workspace"}
          </span>
        </Link>
      </div>

      {/* Center Search Pill matching Monday.com Ctrl+K */}
      <button
        type="button"
        onClick={onOpenSearch}
        className="mx-1 sm:mx-3 flex h-8 flex-1 min-w-[120px] max-w-[360px] items-center justify-between rounded-full border border-[#d0d4e4] bg-white/85 px-3 text-[12.5px] text-[#676879] hover:bg-white hover:border-[#0073ea]/60 transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-2 truncate">
          <Search className="h-3.5 w-3.5 text-[#676879] shrink-0" />
          <span className="truncate">Search for anything...</span>
        </span>
        <span className="hidden sm:inline-flex items-center gap-0.5 rounded bg-[#eceff8] px-1.5 py-0.5 text-[10px] font-semibold text-[#676879]">
          Ctrl K
        </span>
      </button>

      {/* Right Global Utility Bar */}
      <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
        {/* Notifications */}
        <div className="relative">
          <button
            type="button"
            onClick={() =>
              setOpenMenu(openMenu === "notifications" ? null : "notifications")
            }
            className="relative flex h-8 w-8 items-center justify-center rounded-md text-[#323338] hover:bg-white/80 cursor-pointer"
            title="Notifications"
            aria-label="Notifications"
          >
            <Bell className="h-[17px] w-[17px]" strokeWidth={1.75} />
            {unreadNotificationsCount > 0 ? (
              <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#df2f4a] px-1 text-[9.5px] font-bold text-white">
                {unreadNotificationsCount}
              </span>
            ) : null}
          </button>

          {openMenu === "notifications" && (
            <div className="absolute right-0 top-10 z-50 w-80 rounded-[10px] border border-[#d0d4e4] bg-white shadow-xl overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#e6e9ef] px-3.5 py-2.5">
                <span className="text-xs font-semibold text-[#323338]">
                  Notifications
                </span>
                <button
                  type="button"
                  onClick={() => void markNotificationRead({ all: true })}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0073ea] hover:underline cursor-pointer"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all read
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-[#e6e9ef]">
                {notifications.length === 0 ? (
                  <div className="p-5 text-center text-xs text-[#676879]">
                    You&apos;re all caught up.
                  </div>
                ) : (
                  notifications.slice(0, 12).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        void markNotificationRead({ id: n.id });
                        if (n.boardId) {
                          router.push(
                            `/boards/${n.boardId}${n.taskId ? `?task=${n.taskId}` : ""}`,
                          );
                        }
                        setOpenMenu(null);
                      }}
                      className={`flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left hover:bg-[#f5f6f8] cursor-pointer ${
                        !n.isRead ? "bg-[#eef5ff]/60" : ""
                      }`}
                    >
                      <span
                        className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${
                          !n.isRead ? "bg-[#0073ea]" : "bg-transparent"
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[#323338] truncate">
                          {n.title}
                        </div>
                        <div className="text-[11px] text-[#676879] line-clamp-2 mt-0.5">
                          {n.body}
                        </div>
                        <div className="text-[10px] text-[#9699a6] mt-1">
                          {formatRelativeTimestamp(n.createdAt)}
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Inbox */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === "inbox" ? null : "inbox")}
            className="relative flex h-8 w-8 items-center justify-center rounded-md text-[#323338] hover:bg-white/80 cursor-pointer"
            title="Inbox"
            aria-label="Inbox"
          >
            <Inbox className="h-[17px] w-[17px]" strokeWidth={1.75} />
            {recentComments.length > 0 ? (
              <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#323338] px-1 text-[9.5px] font-bold text-white">
                {recentComments.length}
              </span>
            ) : null}
          </button>

          {openMenu === "inbox" && (
            <div className="absolute right-0 top-10 z-50 w-80 rounded-[10px] border border-[#d0d4e4] bg-white shadow-xl overflow-hidden">
              <div className="border-b border-[#e6e9ef] px-3.5 py-2.5 text-xs font-semibold text-[#323338]">
                Update Inbox
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-[#e6e9ef]">
                {recentComments.length === 0 ? (
                  <div className="p-5 text-center text-xs text-[#676879]">
                    No recent task updates or comments.
                  </div>
                ) : (
                  recentComments.map((c) => {
                    const author = profileMap.get(c.authorId);
                    const task = taskMap.get(c.taskId);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          if (task) {
                            router.push(`/boards/${task.boardId}?task=${task.id}`);
                          }
                          setOpenMenu(null);
                        }}
                        className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left hover:bg-[#f5f6f8] cursor-pointer"
                      >
                        <Avatar
                          name={author?.fullName ?? "Team"}
                          color={author?.avatarColor}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-[#323338] truncate">
                            {author?.fullName ?? "Teammate"} on{" "}
                            {task?.title ?? "Task"}
                          </div>
                          <div className="text-[11px] text-[#676879] line-clamp-2 mt-0.5">
                            {c.body}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Invite */}
        <button
          type="button"
          onClick={onOpenInvite}
          className="flex h-8 w-8 items-center justify-center rounded-md text-[#323338] hover:bg-white/80 cursor-pointer"
          title="Invite team member"
          aria-label="Invite team member"
        >
          <UserPlus className="h-[17px] w-[17px]" strokeWidth={1.75} />
        </button>

        {/* Apps / Integrations */}
        <div className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === "apps" ? null : "apps")}
            className="flex h-8 w-8 items-center justify-center rounded-md text-[#323338] hover:bg-white/80 cursor-pointer"
            title="Apps & Integrations"
            aria-label="Apps & Integrations"
          >
            <Puzzle className="h-[17px] w-[17px]" strokeWidth={1.75} />
          </button>
          {openMenu === "apps" && (
            <div className="absolute right-0 top-10 z-50 w-64 rounded-[10px] border border-[#d0d4e4] bg-white p-3 shadow-xl space-y-2">
              <div className="text-xs font-semibold text-[#323338]">
                Connected Modules
              </div>
              <div className="rounded border border-[#e6e9ef] p-2 text-xs">
                <div className="font-medium text-[#323338]">Supabase Backend</div>
                <div className="text-[11px] text-[#676879]">
                  {isSupabaseConfigured()
                    ? "Connected (Auth, Postgres, Realtime, Storage)"
                    : "Ready for credentials in .env.local"}
                </div>
              </div>
              <Link
                href="/settings"
                onClick={() => setOpenMenu(null)}
                className="block text-center rounded bg-[#eef5ff] py-1.5 text-xs font-medium text-[#0073ea] hover:bg-[#dceeff]"
              >
                Manage Connections
              </Link>
            </div>
          )}
        </div>

        {/* Help */}
        <button
          type="button"
          onClick={onOpenHelp}
          className="hidden sm:flex h-8 w-8 items-center justify-center rounded-md text-[#323338] hover:bg-white/80 cursor-pointer"
          title="Help & Shortcuts"
          aria-label="Help"
        >
          <HelpCircle className="h-[17px] w-[17px]" strokeWidth={1.75} />
        </button>

        {/* App Switcher */}
        <div className="relative hidden sm:block">
          <button
            type="button"
            onClick={() =>
              setOpenMenu(openMenu === "switcher" ? null : "switcher")
            }
            className="flex h-8 w-8 items-center justify-center rounded-md text-[#323338] hover:bg-white/80 cursor-pointer"
            title="Switch modules"
            aria-label="Switch modules"
          >
            <LayoutGrid className="h-[17px] w-[17px]" strokeWidth={1.75} />
          </button>

          {openMenu === "switcher" && (
            <div className="absolute right-0 top-10 z-50 w-60 rounded-[10px] border border-[#d0d4e4] bg-white p-2 shadow-xl">
              <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#676879]">
                Vimi Magic Modules
              </div>
              {[
                { label: "Workspace Home", href: "/workspace" },
                { label: "Main Board", href: `/boards/${state?.boards[0]?.id ?? ""}` },
                { label: "Dashboard & Reporting", href: "/dashboard" },
                { label: "My Work", href: "/my-work" },
                { label: "Team Members", href: "/team" },
                { label: "Knowledge Files", href: "/knowledge" },
              ].map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpenMenu(null)}
                  className="block rounded-md px-2.5 py-1.5 text-xs font-medium text-[#323338] hover:bg-[#eef5ff] hover:text-[#0073ea]"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* User Profile */}
        <div className="relative ml-1">
          <button
            type="button"
            onClick={() =>
              setOpenMenu(openMenu === "profile" ? null : "profile")
            }
            className="rounded-full p-0.5 hover:ring-2 hover:ring-[#0073ea]/40 cursor-pointer"
            title={currentUser?.fullName ?? "Profile"}
            aria-label="User profile menu"
          >
            <Avatar
              name={currentUser?.fullName ?? "Vimi User"}
              color={currentUser?.avatarColor ?? "#0073ea"}
              size="md"
            />
          </button>

          {openMenu === "profile" && (
            <div className="absolute right-0 top-10 z-50 w-64 rounded-[10px] border border-[#d0d4e4] bg-white shadow-xl overflow-hidden">
              <div className="border-b border-[#e6e9ef] px-3.5 py-3">
                <div className="text-[13px] font-semibold text-[#323338]">
                  {currentUser?.fullName}
                </div>
                <div className="text-[11px] text-[#676879]">
                  {currentUser?.email}
                </div>
                <span className="mt-1.5 inline-block rounded bg-[#eef5ff] px-2 py-0.5 text-[10.5px] font-semibold uppercase text-[#0073ea]">
                  {currentUser?.role ?? "member"}
                </span>
              </div>

              {state?.persistenceMode === "local-store" && (
                <div className="border-b border-[#e6e9ef] p-2">
                  <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#676879]">
                    Switch Active Member (Local)
                  </div>
                  {state.profiles.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        void switchUser(p.id);
                        setOpenMenu(null);
                      }}
                      className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-[#f5f6f8] cursor-pointer ${
                        p.id === currentUser?.id ? "bg-[#eef5ff] font-semibold" : ""
                      }`}
                    >
                      <Avatar name={p.fullName} color={p.avatarColor} size="xs" />
                      <span className="truncate flex-1">{p.fullName}</span>
                      <span className="text-[10px] text-[#676879] uppercase">
                        {p.role}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <div className="p-1.5">
                <Link
                  href="/settings"
                  onClick={() => setOpenMenu(null)}
                  className="flex items-center gap-2 rounded px-2.5 py-1.5 text-xs text-[#323338] hover:bg-[#f5f6f8]"
                >
                  <Settings className="h-3.5 w-3.5 text-[#676879]" />
                  Workspace Settings
                </Link>
                {isSupabaseConfigured() ? (
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-xs text-[#df2f4a] hover:bg-[#fff0f2] cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </button>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
