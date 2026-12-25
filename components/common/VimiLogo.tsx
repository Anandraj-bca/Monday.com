"use client";

import React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";

export function VimiLogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-label="Vimi Magic"
      className={cn("h-7 w-7 shrink-0", className)}
    >
      <rect width="32" height="32" rx="8" fill="#0073ea" />
      <path
        d="M8.5 10.5L16 23L23.5 10.5H19.4L16 16.5L12.6 10.5H8.5Z"
        fill="#ffffff"
      />
      <circle cx="16" cy="9" r="2.1" fill="#00c875" />
    </svg>
  );
}

export function VimiWordmark({
  showTagline = false,
  className,
}: {
  showTagline?: boolean;
  className?: string;
}) {
  return (
    <Link href="/workspace" className={cn("flex items-center gap-2", className)}>
      <VimiLogoMark />
      <div className="leading-none">
        <div className="text-[14px] font-bold tracking-tight text-[#323338]">
          VIMI <span className="text-[#0073ea]">WORKSPACE</span>
        </div>
        {showTagline ? (
          <div className="text-[10px] font-medium text-[#676879] mt-0.5">
            Plan. Manage. Deliver.
          </div>
        ) : null}
      </div>
    </Link>
  );
}
