"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Database, Settings, Sparkles, AlertCircle } from "lucide-react";
import type { AiConfigurationStatus } from "@/lib/supabase/config";

interface HealthResponse {
  ok: boolean;
  product: string;
  organization: string;
  persistenceMode: "supabase" | "local-store";
  supabaseConfigured: boolean;
  serviceRoleConfigured: boolean;
  ai: AiConfigurationStatus;
}

export default function SettingsPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json())
      .then((data: HealthResponse) => setHealth(data))
      .catch(() => setHealth(null));
  }, []);

  return (
    <div className="flex-1 overflow-y-auto bg-white p-5 sm:p-7 pb-20 space-y-6">
      <div className="flex items-center gap-2.5 border-b border-[#e6e9ef] pb-4">
        <Settings className="h-5 w-5 text-[#0073ea]" />
        <div>
          <h1 className="text-[20px] font-semibold text-[#323338]">
            Workspace & Integration Settings
          </h1>
          <p className="text-xs text-[#676879]">
            Inspect Supabase database connectivity, AI provider status, and security configuration for Vimi Magic.
          </p>
        </div>
      </div>

      {/* Supabase Status */}
      <div className="rounded-[8px] border border-[#d0d4e4] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-[#0073ea]" />
            <h2 className="text-sm font-semibold text-[#323338]">
              Supabase PostgreSQL, Auth, Realtime & Storage
            </h2>
          </div>
          {health?.supabaseConfigured ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#00c875]/15 px-2.5 py-0.5 text-xs font-semibold text-[#037f4c]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Connected
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#eef5ff] px-2.5 py-0.5 text-xs font-semibold text-[#0060b9]">
              <AlertCircle className="h-3.5 w-3.5" />
              Local Workspace Persistence Mode
            </span>
          )}
        </div>

        <p className="text-xs text-[#676879] leading-relaxed">
          {health?.supabaseConfigured
            ? "Connected to Supabase. Auth route protection, PostgreSQL persistence, Row Level Security, Realtime subscriptions, and Storage buckets are active."
            : "Supabase environment variables are not set yet, so changes persist locally in .vimi-data/workspace.json via /api/workspace-state. Add your Supabase keys to .env.local and run supabase/migrations/202612250001_initial_vimi_workspace.sql to switch seamlessly to Supabase."}
        </p>

        <div className="rounded-md border border-[#e6e9ef] bg-[#fafbfc] p-3 font-mono text-[11px] text-[#323338] space-y-1">
          <div>NEXT_PUBLIC_SUPABASE_URL=...</div>
          <div>NEXT_PUBLIC_SUPABASE_ANON_KEY=...</div>
          <div>SUPABASE_SERVICE_ROLE_KEY=... (server-only)</div>
        </div>
      </div>

      {/* AI Provider Readiness */}
      <div className="rounded-[8px] border border-[#d0d4e4] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#0073ea]" />
            <h2 className="text-sm font-semibold text-[#323338]">
              AI Assistant Providers (Server-Only)
            </h2>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              health?.ai.configured
                ? "bg-[#00c875]/15 text-[#037f4c]"
                : "bg-[#fff4e5] text-[#a86200]"
            }`}
          >
            {health?.ai.configured
              ? `Active: ${health.ai.activeProvider?.toUpperCase()}`
              : "Setup Required"}
          </span>
        </div>

        <p className="text-xs text-[#676879]">
          Keys are evaluated strictly on the server inside{" "}
          <code>/api/ai</code> and are never exposed to browser bundles.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(health?.ai.availableProviders ?? []).map((prov) => (
            <div
              key={prov.id}
              className="rounded-md border border-[#e6e9ef] p-3 text-xs space-y-1"
            >
              <div className="font-semibold text-[#323338]">{prov.label}</div>
              <div className="font-mono text-[11px] text-[#676879]">
                {prov.envVar}
              </div>
              <div
                className={`text-[11px] font-semibold ${
                  prov.configured ? "text-[#037f4c]" : "text-[#9699a6]"
                }`}
              >
                {prov.configured ? "Configured" : "Not configured"}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
