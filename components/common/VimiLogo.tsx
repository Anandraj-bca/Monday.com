"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";

export function VimiLogoMark({ className }: { className?: string }) {
  return (
    <Image
      src="/brand/vimimagic-mark.png"
      alt="Vimi Magic"
      width={32}
      height={32}
      className={cn("h-7 w-7 shrink-0 object-contain", className)}
      priority
    />
  );
}

export function VimiWordmark({
  href = "/workspace",
  showTagline = false,
  heightClass = "h-6 sm:h-7",
  className,
}: {
  href?: string;
  showTagline?: boolean;
  heightClass?: string;
  className?: string;
}) {
  return (
    <Link href={href} className={cn("flex items-center gap-2 shrink-0", className)}>
      <div className="flex flex-col leading-none">
        <Image
          src="/brand/vimimagic-logo.png"
          alt="Vimi Magic Workspace"
          width={186}
          height={30}
          className={cn("w-auto object-contain", heightClass)}
          priority
        />
        {showTagline ? (
          <span className="text-[10px] font-semibold tracking-wider uppercase text-[#676879] mt-1">
            Plan. Manage. Deliver.
          </span>
        ) : null}
      </div>
    </Link>
  );
}
