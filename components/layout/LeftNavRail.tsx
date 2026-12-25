"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AudioLines,
  Bot,
  HeartPulse,
  LayoutGrid,
  MoreHorizontal,
  Sparkles,
  Workflow,
  Star,
  CalendarCheck2,
  Wand2,
  BookOpen,
  Cpu,
  SlidersHorizontal,
} from "lucide-react";
import { GLOBAL_NAV_ITEMS, MORE_MENU_ITEMS } from "@/config/navigation";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { cn } from "@/lib/utils/cn";

const ICON_MAP = {
  workspace: LayoutGrid,
  sidekick: Sparkles,
  agents: Bot,
  vibe: HeartPulse,
  workflows: Workflow,
  notetaker: AudioLines,
  more: MoreHorizontal,
} as const;

const MORE_ICONS: Record<string, React.ReactNode> = {
  favorites: <Star className="h-3.5 w-3.5 text-[#676879]" />,
  "my-work": <CalendarCheck2 className="h-3.5 w-3.5 text-[#676879]" />,
  templates: <Wand2 className="h-3.5 w-3.5 text-[#676879]" />,
  docs: <BookOpen className="h-3.5 w-3.5 text-[#676879]" />,
  autopilot: <Cpu className="h-3.5 w-3.5 text-[#676879]" />,
  customize: <SlidersHorizontal className="h-3.5 w-3.5 text-[#676879]" />,
};

export function LeftNavRail({
  onOpenAgents,
  onOpenVibe,
  onOpenWorkflows,
}: {
  onOpenAgents: () => void;
  onOpenVibe: () => void;
  onOpenWorkflows: () => void;
}) {
  const pathname = usePathname();
  const { setAiPanelOpen, isAiPanelOpen } = useWorkspaceStore();
  const [moreOpen, setMoreOpen] = useState(false);

  return (
    <nav
      aria-label="Global navigation"
      className="relative z-20 hidden md:flex w-[64px] shrink-0 flex-col items-center gap-1.5 bg-[#eceff8] py-2.5 px-1.5 select-none"
    >
      {GLOBAL_NAV_ITEMS.map((item) => {
        const Icon = ICON_MAP[item.id];
        const isWorkspaceActive =
          item.id === "workspace" &&
          (pathname.startsWith("/workspace") ||
            pathname.startsWith("/boards") ||
            pathname.startsWith("/dashboard") ||
            pathname.startsWith("/my-work") ||
            pathname.startsWith("/team") ||
            pathname.startsWith("/knowledge"));
        const isNotetakerActive =
          item.id === "notetaker" && pathname.startsWith("/meetings");
        const isActive =
          isWorkspaceActive ||
          isNotetakerActive ||
          (item.id === "sidekick" && isAiPanelOpen) ||
          (item.id === "more" && moreOpen);

        const itemClass = cn(
          "flex w-full flex-col items-center justify-center gap-1 rounded-[8px] py-1.5 px-1 text-[10.5px] font-medium transition-colors cursor-pointer",
          isActive
            ? "text-[#0073ea]"
            : "text-[#676879] hover:bg-white/65 hover:text-[#323338]",
        );

        const iconBoxClass = cn(
          "flex h-8 w-8 items-center justify-center rounded-[8px] transition-colors",
          isActive ? "bg-[#cce5ff] text-[#0073ea]" : "text-current",
        );

        if (item.href) {
          return (
            <Link key={item.id} href={item.href} className={itemClass}>
              <span className={iconBoxClass}>
                <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </span>
              <span className="leading-tight">{item.label}</span>
            </Link>
          );
        }

        const handleClick = () => {
          if (item.id === "sidekick") {
            setMoreOpen(false);
            setAiPanelOpen(!isAiPanelOpen);
          } else if (item.id === "agents") {
            setMoreOpen(false);
            onOpenAgents();
          } else if (item.id === "vibe") {
            setMoreOpen(false);
            onOpenVibe();
          } else if (item.id === "workflows") {
            setMoreOpen(false);
            onOpenWorkflows();
          } else if (item.id === "more") {
            setMoreOpen((prev) => !prev);
          }
        };

        return (
          <button
            key={item.id}
            type="button"
            onClick={handleClick}
            className={itemClass}
          >
            <span className={iconBoxClass}>
              <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </span>
            <span className="leading-tight">{item.label}</span>
          </button>
        );
      })}

      {/* Floating More Menu Popover matching Reference Screenshot 3 */}
      {moreOpen && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setMoreOpen(false)}
          />
          <div className="absolute bottom-3 left-[66px] z-40 w-52 rounded-[10px] border border-[#d0d4e4] bg-white py-2 shadow-xl">
            {MORE_MENU_ITEMS.map((menuItem, idx) => (
              <React.Fragment key={menuItem.id}>
                {idx === 2 || idx === 5 ? (
                  <div className="my-1.5 border-t border-[#e6e9ef]" />
                ) : null}
                <Link
                  href={menuItem.href}
                  onClick={() => setMoreOpen(false)}
                  className="flex items-center gap-2.5 px-3.5 py-2 text-[13px] font-medium text-[#323338] hover:bg-[#f5f6f8]"
                >
                  {MORE_ICONS[menuItem.id]}
                  <span>{menuItem.label}</span>
                </Link>
              </React.Fragment>
            ))}
          </div>
        </>
      )}
    </nav>
  );
}
