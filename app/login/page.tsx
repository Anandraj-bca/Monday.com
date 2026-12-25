"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Lock, Mail, ShieldCheck } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function LoginPage() {
  const router = useRouter();
  const supabaseReady = isSupabaseConfigured();
  const [mode, setMode] = useState<"signin" | "signup" | "bootstrap">("signin");
  const [needsInitialAdmin, setNeedsInitialAdmin] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!supabaseReady) return;
    fetch("/api/auth/bootstrap")
      .then((res) => res.json())
      .then((data: { needsInitialAdmin?: boolean }) => {
        if (data.needsInitialAdmin) {
          setNeedsInitialAdmin(true);
          setMode("bootstrap");
        }
      })
      .catch(() => undefined);
  }, [supabaseReady]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabaseReady) {
      router.push("/workspace");
      return;
    }

    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const supabase = createSupabaseBrowserClient();
      if (mode === "bootstrap") {
        const res = await fetch("/api/auth/bootstrap", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: fullName.trim(),
            email: email.trim(),
            password,
          }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok) throw new Error(data.error ?? "Admin setup failed");
        const signInRes = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInRes.error) throw signInRes.error;
        router.push("/workspace");
        router.refresh();
      } else if (mode === "signin") {
        const res = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (res.error) throw res.error;
        router.push("/workspace");
        router.refresh();
      } else {
        const res = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() || email.split("@")[0] },
          },
        });
        if (res.error) throw res.error;
        if (res.data.session) {
          router.push("/workspace");
          router.refresh();
          return;
        }
        setMessage(
          "Account created. Check your inbox if email confirmation is enabled, or sign in directly.",
        );
        setMode("signin");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Authentication request failed.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#eceff8] p-4">
      <div className="w-full max-w-md rounded-[12px] border border-[#d0d4e4] bg-white p-7 shadow-lg space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <Image
              src="/brand/vimimagic-logo.png"
              alt="Vimi Magic"
              width={180}
              height={32}
              className="h-8 w-auto object-contain"
              priority
            />
          </div>
          <h1 className="text-xl font-bold text-[#323338]">VIMI WORKSPACE</h1>
          <p className="text-xs text-[#676879]">
            Plan. Manage. Deliver. · Internal Vimi Magic Operations
          </p>
        </div>

        {!supabaseReady ? (
          <div className="rounded-lg border border-[#0073ea]/30 bg-[#eef5ff] p-4 space-y-2.5 text-xs">
            <div className="flex items-center gap-2 font-semibold text-[#0060b9]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Supabase Auth Not Configured Yet
            </div>
            <p className="text-[#323338] leading-relaxed">
              Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
              <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in <code>.env.local</code>{" "}
              to enforce Supabase Auth. You can enter the workspace now in Local
              Persistence Mode.
            </p>
            <Link href="/workspace" className="block">
              <Button variant="primary" className="w-full">
                Enter Vimi Workspace
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "bootstrap" && (
              <div className="rounded-lg border border-[#0073ea]/30 bg-[#eef5ff] p-3 text-xs text-[#0060b9] flex items-start gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <strong>First-Time Setup:</strong> Create your primary Vimi
                  Magic <strong>Admin</strong> account to initialize workspace
                  access.
                </div>
              </div>
            )}

            {(mode === "signup" || mode === "bootstrap") && (
              <div>
                <label className="block text-xs font-medium text-[#323338] mb-1">
                  Full Name
                </label>
                <Input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Anand Baskaran"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#323338] mb-1">
                Work Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-[#9699a6]" />
                <Input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@vimimagic.com"
                  className="pl-8"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#323338] mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-[#9699a6]" />
                <Input
                  required
                  type="password"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pl-8"
                />
              </div>
            </div>

            {error && (
              <div className="rounded border border-[#df2f4a]/40 bg-[#fff0f2] px-3 py-2 text-xs text-[#df2f4a]">
                {error}
              </div>
            )}
            {message && (
              <div className="rounded border border-[#00c875]/40 bg-[#e9fbf2] px-3 py-2 text-xs text-[#037f4c]">
                {message}
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              className="w-full h-9"
              disabled={loading}
            >
              {loading
                ? "Please wait..."
                : mode === "bootstrap"
                  ? "Create Admin & Enter Workspace"
                  : mode === "signin"
                    ? "Sign In to Vimi Workspace"
                    : "Create Team Account"}
            </Button>

            <div className="text-center text-xs text-[#676879] pt-1">
              {mode === "bootstrap" ? (
                <button
                  type="button"
                  onClick={() => setMode("signin")}
                  className="text-[#0073ea] hover:underline cursor-pointer"
                >
                  Already have an account? Sign in
                </button>
              ) : mode === "signin" ? (
                <button
                  type="button"
                  onClick={() =>
                    setMode(needsInitialAdmin ? "bootstrap" : "signup")
                  }
                  className="text-[#0073ea] hover:underline cursor-pointer"
                >
                  {needsInitialAdmin
                    ? "First time? Create Workspace Admin"
                    : "Invited employee? Create your account"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setMode("signin")}
                  className="text-[#0073ea] hover:underline cursor-pointer"
                >
                  Already registered? Sign in
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
