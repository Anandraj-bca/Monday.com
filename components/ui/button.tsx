"use client";

import React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils/cn";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 rounded-[4px] text-[13px] font-medium transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-50 select-none whitespace-nowrap",
  {
    variants: {
      variant: {
        primary: "bg-[#0073ea] text-white hover:bg-[#0060b9]",
        outline:
          "border border-[#c3c6d4] bg-white text-[#323338] hover:bg-[#f5f6f8]",
        ghost: "text-[#323338] hover:bg-[#eceff8]",
        subtle: "bg-[#eceff8] text-[#323338] hover:bg-[#dcdfec]",
        danger: "bg-[#df2f4a] text-white hover:bg-[#c5243d]",
      },
      size: {
        sm: "h-7 px-2.5 text-xs",
        md: "h-8 px-3 text-[13px]",
        lg: "h-9 px-4 text-sm",
        icon: "h-8 w-8 p-0",
      },
    },
    defaultVariants: {
      variant: "outline",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
Button.displayName = "Button";
