"use client";

import React from "react";
import { cn } from "@/lib/utils/cn";

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "h-8 w-full rounded-[4px] border border-[#c3c6d4] bg-white px-2.5 text-[13px] text-[#323338] placeholder:text-[#9699a6] focus:border-[#0073ea] focus:outline-none focus:ring-2 focus:ring-[#0073ea]/15 disabled:bg-[#f5f6f8]",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";
