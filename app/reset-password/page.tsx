"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Lock } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: updErr } = await supabase.auth.updateUser({ password });
      if (updErr) {
        setError(updErr.message);
        return;
      }
      setDone(true);
      setTimeout(() => {
        router.replace("/login");
      }, 1500);
    } catch {
      setError("Unable to update password right now.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f4f6fa] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#e6e9ef] shadow-lg p-8">
        <div className="flex items-center gap-2.5 mb-6">
          <Image
            src="/brand/vimimagic-logo.png"
            alt="Vimi Magic"
            width={34}
            height={34}
            className="rounded-lg border border-[#e6e9ef] object-contain"
          />
          <div>
            <div className="text-sm font-bold text-[#323338]">VIMI WORKSPACE</div>
            <div className="text-[11px] text-[#676879]">Password Recovery</div>
          </div>
        </div>

        <h1 className="text-xl font-bold text-[#323338]">Set a New Password</h1>
        <p className="text-xs text-[#676879] mt-1 mb-5">
          Choose a strong password to restore access to your Vimi Magic account.
        </p>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {done ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Password updated! Redirecting you to sign in...</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#323338] mb-1">
                New Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#676879] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#d0d4e4] text-sm focus:outline-none focus:border-[#0073ea]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#323338] mb-1">
                Confirm New Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#676879] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#d0d4e4] text-sm focus:outline-none focus:border-[#0073ea]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full h-10 rounded-xl bg-[#0073ea] hover:bg-[#0060b9] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
            >
              {saving ? "Updating..." : "Update Password"}
            </button>
          </form>
        )}

        <div className="mt-5 text-center">
          <Link href="/login" className="text-xs text-[#0073ea] hover:underline">
            Return to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
