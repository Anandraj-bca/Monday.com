"use client";

import React from "react";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export function LoadingWorkspaceSkeleton() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#eceff8]">
      <div className="flex flex-col items-center gap-3 rounded-xl border border-[#d0d4e4] bg-white px-8 py-6 shadow-sm">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#0073ea] border-t-transparent" />
        <p className="text-[13px] font-medium text-[#676879]">
          Loading Vimi Workspace...
        </p>
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-lg border border-dashed border-[#d0d4e4] bg-[#fafbfc] px-6 py-10 text-center",
        className,
      )}
    >
      <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#eef5ff] text-[#0073ea]">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-[#323338]">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-[#676879]">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ComingSoonBanner({
  moduleName,
  description,
}: {
  moduleName: string;
  description: string;
}) {
  return (
    <div className="rounded-lg border border-[#d0d4e4] bg-[#fafbfc] p-5 text-center">
      <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-[#eef5ff] text-[#0073ea]">
        <Sparkles className="h-4 w-4" />
      </div>
      <div className="inline-flex items-center gap-1.5 rounded-full bg-[#cce5ff] px-2.5 py-0.5 text-[11px] font-semibold text-[#0060b9]">
        Coming Soon
      </div>
      <h4 className="mt-2 text-sm font-semibold text-[#323338]">{moduleName}</h4>
      <p className="mt-1 text-xs text-[#676879] leading-relaxed">{description}</p>
    </div>
  );
}
