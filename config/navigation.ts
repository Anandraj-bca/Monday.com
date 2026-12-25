export interface GlobalNavItem {
  id:
    | "workspace"
    | "sidekick"
    | "agents"
    | "vibe"
    | "workflows"
    | "notetaker"
    | "more";
  label: string;
  href?: string;
}

export const GLOBAL_NAV_ITEMS: GlobalNavItem[] = [
  { id: "workspace", label: "Workspace", href: "/workspace" },
  { id: "sidekick", label: "Sidekick" },
  { id: "agents", label: "Agents" },
  { id: "vibe", label: "Vibe" },
  { id: "workflows", label: "Workflows" },
  { id: "notetaker", label: "Notetaker", href: "/meetings" },
  { id: "more", label: "More" },
];

export const MORE_MENU_ITEMS = [
  { id: "favorites", label: "Favorites", href: "/workspace?filter=favorites" },
  { id: "my-work", label: "My work", href: "/my-work" },
  { id: "templates", label: "Template center", href: "/workspace?modal=templates" },
  { id: "docs", label: "Docs hub", href: "/knowledge" },
  { id: "autopilot", label: "Autopilot hub", href: "/settings?tab=automations" },
  { id: "customize", label: "Customize menu", href: "/settings" },
];
