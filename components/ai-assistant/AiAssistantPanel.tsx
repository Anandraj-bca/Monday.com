"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  Bot,
  Send,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AiActionType } from "@/types/domain";
import type { AiConfigurationStatus } from "@/lib/supabase/config";

const SUGGESTED_ACTIONS: Array<{
  action: AiActionType;
  label: string;
  prompt: string;
}> = [
  {
    action: "daily_work",
    label: "Daily work summary",
    prompt: "Summarize what our team needs to complete today.",
  },
  {
    action: "overdue_analysis",
    label: "Overdue analysis",
    prompt: "Identify overdue tasks and summarize their current blockers.",
  },
  {
    action: "workload_insights",
    label: "Workload insights",
    prompt: "Which Vimi Magic team members currently have the highest task load?",
  },
  {
    action: "progress_summary",
    label: "Progress summary",
    prompt: "Generate a concise progress summary across the active board.",
  },
  {
    action: "task_creation",
    label: "Draft task from note",
    prompt:
      "Convert this into a task: Prepare Diwali brand reel launch deck by next Friday assigned to Meera.",
  },
  {
    action: "search_assistance",
    label: "Search assistance",
    prompt: "Find tasks that are stuck or missing a due date or owner.",
  },
];

export function FloatingAiPill() {
  const { setAiPanelOpen, currentUser } = useWorkspaceStore();

  return (
    <button
      type="button"
      onClick={() => setAiPanelOpen(true)}
      className="fixed bottom-4 right-5 z-30 flex items-center gap-2 rounded-full border border-[#d0d4e4] bg-white pl-3.5 pr-2 py-1.5 shadow-[0_4px_18px_rgba(15,23,42,0.12)] hover:border-[#0073ea] transition-all cursor-pointer group"
      aria-label="Open Vimi AI Assistant"
    >
      <Sparkles className="h-4 w-4 text-[#0073ea] group-hover:scale-110 transition-transform" />
      <span className="text-[12.5px] text-[#676879] font-medium">
        Ask, create, analyze
      </span>
      <span
        className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white"
        style={{ backgroundColor: currentUser?.avatarColor ?? "#00c875" }}
      >
        {(currentUser?.fullName ?? "VM").slice(0, 1).toUpperCase()}
      </span>
    </button>
  );
}

export function AiAssistantPanel({
  activeBoardId,
  activeTaskId,
}: {
  activeBoardId?: string;
  activeTaskId?: string;
}) {
  const {
    isAiPanelOpen,
    setAiPanelOpen,
    aiInitialPrompt,
  } = useWorkspaceStore();

  if (!isAiPanelOpen) return null;

  return (
    <AiAssistantPanelBody
      key={aiInitialPrompt ?? "base"}
      initialPrompt={aiInitialPrompt ?? ""}
      activeBoardId={activeBoardId}
      activeTaskId={activeTaskId}
      onClose={() => setAiPanelOpen(false)}
    />
  );
}

function AiAssistantPanelBody({
  initialPrompt,
  activeBoardId,
  activeTaskId,
  onClose,
}: {
  initialPrompt: string;
  activeBoardId?: string;
  activeTaskId?: string;
  onClose: () => void;
}) {
  const [status, setStatus] = useState<AiConfigurationStatus | null>(null);
  const [prompt, setPrompt] = useState(initialPrompt);
  const [selectedAction, setSelectedAction] = useState<AiActionType>("freeform");
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/ai")
      .then((res) => res.json())
      .then((data: AiConfigurationStatus) => setStatus(data))
      .catch(() => setStatus(null));
  }, []);

  const runPrompt = async (action: AiActionType, text: string) => {
    if (!text.trim()) return;
    setLoading(true);
    setErrorMsg(null);
    setResponse(null);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          prompt: text.trim(),
          boardId: activeBoardId,
          taskId: activeTaskId,
        }),
      });
      const data = (await res.json()) as {
        configured: boolean;
        answer: string | null;
        error?: string;
        setup?: AiConfigurationStatus;
      };
      if (data.setup) setStatus(data.setup);
      if (!data.configured) {
        setErrorMsg(
          "AI provider credentials are not configured. Add an API key in .env.local to enable live AI responses.",
        );
      } else if (data.error) {
        setErrorMsg(data.error);
      } else {
        setResponse(data.answer);
      }
    } catch {
      setErrorMsg("Unable to reach /api/ai endpoint.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <aside
      aria-label="Vimi AI Assistant"
      className="fixed bottom-16 right-5 z-40 w-[380px] max-w-[calc(100vw-24px)] rounded-[12px] border border-[#d0d4e4] bg-white shadow-2xl overflow-hidden flex flex-col max-h-[75vh]"
    >
      <div className="flex items-center justify-between border-b border-[#e6e9ef] bg-[#f8f9fc] px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#eef5ff] text-[#0073ea]">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <div className="text-[13px] font-semibold text-[#323338]">
              Vimi Sidekick
            </div>
            <div className="text-[11px] text-[#676879]">
              {status?.configured
                ? `Connected: ${status.activeProvider?.toUpperCase()}`
                : "API Setup Required"}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-[#676879] hover:bg-[#eceff8] hover:text-[#323338] cursor-pointer"
          aria-label="Close AI panel"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
        {status && !status.configured ? (
          <div className="rounded-lg border border-[#d0d4e4] bg-[#f8f9fc] p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#323338]">
              <AlertCircle className="h-4 w-4 text-[#fdab3d] shrink-0" />
              AI Provider Not Configured
            </div>
            <p className="text-xs text-[#676879] leading-relaxed">
              Vimi Sidekick is ready for <strong>Google Gemini</strong>,{" "}
              <strong>OpenAI</strong>, or <strong>Anthropic Claude</strong>. No
              API keys are currently set on the server, and fake responses are
              never generated.
            </p>
            <div className="rounded border border-[#e6e9ef] bg-white p-2.5 text-[11px] font-mono text-[#323338] space-y-1">
              <div># .env.local (server-only)</div>
              <div>AI_PROVIDER=gemini</div>
              <div>GEMINI_API_KEY=your_key_here</div>
            </div>
            <Link
              href="/settings?tab=ai"
              onClick={onClose}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0073ea] hover:underline"
            >
              <Settings className="h-3.5 w-3.5" />
              Open AI Configuration Status
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        ) : null}

        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#676879] mb-2">
            Suggested Actions
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_ACTIONS.map((item) => (
              <button
                key={item.action}
                type="button"
                onClick={() => {
                  setSelectedAction(item.action);
                  setPrompt(item.prompt);
                  void runPrompt(item.action, item.prompt);
                }}
                className="rounded-full border border-[#d0d4e4] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#323338] hover:border-[#0073ea] hover:bg-[#eef5ff] hover:text-[#0073ea] transition-colors cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {errorMsg ? (
          <div className="rounded-lg border border-[#fdab3d]/50 bg-[#fff8eb] p-3 text-xs text-[#323338]">
            {errorMsg}
          </div>
        ) : null}

        {response ? (
          <div className="rounded-lg border border-[#e6e9ef] bg-[#f8f9fc] p-3 text-[12.5px] text-[#323338] whitespace-pre-wrap leading-relaxed">
            {response}
          </div>
        ) : null}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runPrompt(selectedAction, prompt);
        }}
        className="border-t border-[#e6e9ef] p-3 flex items-center gap-2 bg-white"
      >
        <Input
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ask anything about boards, deadlines, or workload..."
          className="flex-1 h-8 text-xs"
        />
        <Button
          type="submit"
          variant="primary"
          size="sm"
          disabled={loading || !prompt.trim()}
        >
          {loading ? "..." : <Send className="h-3.5 w-3.5" />}
        </Button>
      </form>
    </aside>
  );
}
