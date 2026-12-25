import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ShieldAlert, ArrowLeft } from "lucide-react";

export default function AccessDeniedPage() {
  return (
    <div className="min-h-screen bg-[#f4f6fa] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#e6e9ef] shadow-lg p-8 text-center">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-red-50 border border-red-100 flex items-center justify-center text-red-600 mb-4">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <div className="flex flex-col items-center gap-1 mb-4">
          <Image
            src="/brand/vimimagic-logo.png"
            alt="Vimi Magic"
            width={162}
            height={26}
            className="h-6 w-auto object-contain"
          />
          <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#676879]">
            Workspace Security
          </span>
        </div>
        <h1 className="text-xl font-bold text-[#323338]">Access Denied</h1>
        <p className="text-sm text-[#676879] mt-2 mb-6 leading-relaxed">
          You do not have permission to open this area. Administrator-only controls,
          organization settings, and directory management are restricted.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
          <Link
            href="/my-work"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0073ea] text-white text-sm font-semibold hover:bg-[#0060b9]"
          >
            <ArrowLeft className="w-4 h-4" />
            Go to My Work
          </Link>
          <Link
            href="/login"
            className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-2.5 rounded-xl border border-[#d0d4e4] text-sm font-medium text-[#323338] hover:bg-[#f6f7fb]"
          >
            Switch Account
          </Link>
        </div>
      </div>
    </div>
  );
}
