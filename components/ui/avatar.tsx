"use client";

import React from "react";
import { User } from "lucide-react";
import { cn } from "@/lib/utils/cn";

interface AvatarProps {
  name?: string | null;
  color?: string;
  size?: "xs" | "sm" | "md" | "lg";
  unassigned?: boolean;
  className?: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function Avatar({
  name,
  color = "#0073ea",
  size = "sm",
  unassigned = false,
  className,
}: AvatarProps) {
  const sizeClass =
    size === "xs"
      ? "h-5 w-5 text-[9px]"
      : size === "sm"
        ? "h-6 w-6 text-[10px]"
        : size === "md"
          ? "h-7 w-7 text-[11px]"
          : "h-9 w-9 text-xs";

  if (unassigned || !name) {
    return (
      <span
        className={cn(
          "inline-flex items-center justify-center rounded-full border border-[#c3c6d4] bg-[#f5f6f8] text-[#9699a6] shrink-0",
          sizeClass,
          className,
        )}
        title="Unassigned"
      >
        <User className="h-3.5 w-3.5" strokeWidth={1.6} />
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-full font-semibold text-white shrink-0 select-none ring-1 ring-white",
        sizeClass,
        className,
      )}
      style={{ backgroundColor: color }}
      title={name}
    >
      {getInitials(name)}
    </span>
  );
}
