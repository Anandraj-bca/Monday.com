"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { useToast } from "@/hooks/useToast";
import { Button } from "@/components/ui/button";
import { formatShortDate } from "@/lib/utils/dates";

interface DetailData {
  slug?: string;
  meeting: {
    id: string;
    title: string;
    platform: string;
    status: string;
    consent_confirmed: boolean;
    visibility: string;
    created_at: string;
  };
  participants: Array<{ id: string; display_name: string; email: string; consent_given: boolean }>;
  recordings: Array<{ id: string; title: string; signedAccessEndpoint: string | null; mime_type: string }>;
  segments: Array<{
    id: string;
    segment_index: number;
    speaker_label: string;
    speaker_verified: boolean;
    start_ms: number;
    text: string;
  }>;
  summary: {
    executive_summary: string;
    discussion_topics: string[];
    key_points: string[];
    unresolved_questions: string[];
    follow_up_recommendations: string[];
    model_used: string;
  } | null;
  decisions: Array<{ id: string; statement: string; confidence_label: string; status: string }>;
  actionItems: Array<{
    id: string;
    title: string;
    description: string;
    suggested_owner_name: string;
    suggested_priority: string;
    suggested_due_date: string | null;
    confidence_label: string;
    approval_status: string;
    linked_task_id: string | null;
  }>;
  jobs: Array<{ id: string; job_type: string; status: string; error_message: string | null }>;
  auditLogs: Array<{ id: string; details: string; created_at: string }>;
}

function fmtMs(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function MeetingDetailPage() {
  const params = useParams<{ id: string }>();
  const { state, currentUser, refreshState } = useWorkspaceStore();
  const { toast } = useToast();

  const [data, setData] = useState<DetailData | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  const isAdmin =
    currentUser?.role === "admin" || currentUser?.role === "super_admin";

  const load = useCallback(async () => {
    const res = await fetch(`/api/meetings/${params.id}`);
    const body = (await res.json()) as DetailData & { error?: string };
    if (!res.ok) {
      setErrorMsg(body.error ?? "Unable to load meeting.");
      return;
    }
    setData(body);
    if (body.slug && params.id !== body.slug) {
      window.history.replaceState(null, "", `/meetings/${body.slug}`);
    }
  }, [params.id]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const handleProcess = async () => {
    setProcessing(true);
    try {
      const targetId = data?.meeting.id ?? params.id;
      const res = await fetch(`/api/meetings/${targetId}/process`, { method: "POST" });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast({ title: "Processing failed", description: body.error, variant: "error" });
      } else {
        toast({ title: "Meeting analyzed cleanly", variant: "success" });
      }
      await load();
    } finally {
      setProcessing(false);
    }
  };

  const handleReview = async (itemId: string, action: "approve" | "reject") => {
    const primaryBoard = state?.boards[0];
    const primaryGroup = state?.groups.find((g) => g.boardId === primaryBoard?.id);
    const targetId = data?.meeting.id ?? params.id;
    const res = await fetch(`/api/meetings/${targetId}/action-items/${itemId}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        boardId: primaryBoard?.id,
        groupId: primaryGroup?.id,
      }),
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      toast({ title: "Review failed", description: body.error, variant: "error" });
      return;
    }
    toast({
      title: action === "approve" ? "Task created on board" : "Rejected",
      variant: "success",
    });
    await Promise.all([load(), refreshState()]);
  };

  const handleExportTranscript = () => {
    if (!data) return;
    const text = data.segments
      .map((s) => `[${fmtMs(s.start_ms)}] ${s.speaker_label}: ${s.text}`)
      .join("\n");
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${data.meeting.title.replace(/[^a-zA-Z0-9_-]/g, "_")}-transcript.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (errorMsg) {
    return (
      <div className="flex-1 p-8 bg-white">
        <Link href="/meetings" className="text-xs text-[#0073ea] hover:underline">
          ← Back to Meeting Intelligence
        </Link>
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
          {errorMsg}
        </div>
      </div>
    );
  }

  if (!data) {
    return <div className="flex-1 p-8 text-xs text-[#676879]">Loading meeting record...</div>;
  }

  return (
    <div className="flex-1 overflow-y-auto bg-[#fafbfc] p-5 sm:p-7 pb-20 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#d0d4e4] rounded-[10px] p-5">
        <div>
          <Link href="/meetings" className="inline-flex items-center gap-1 text-xs text-[#0073ea] hover:underline mb-1">
            <ArrowLeft className="h-3.5 w-3.5" />
            Meeting Intelligence
          </Link>
          <h1 className="text-xl font-semibold text-[#323338]">{data.meeting.title}</h1>
          <div className="text-xs text-[#676879] mt-0.5 flex flex-wrap items-center gap-2">
            <span>{data.meeting.platform.replace("_", " ").toUpperCase()}</span>
            <span>· {formatShortDate(data.meeting.created_at)}</span>
            <span>· Status: {data.meeting.status.toUpperCase()}</span>
            {data.meeting.consent_confirmed && (
              <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                <ShieldCheck className="h-3.5 w-3.5" /> Consent confirmed
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={handleExportTranscript} disabled={data.segments.length === 0}>
            <Download className="h-3.5 w-3.5" />
            Export Transcript
          </Button>
          <Button variant="primary" onClick={() => void handleProcess()} disabled={processing}>
            {processing ? (
              <>
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                Processing...
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                Run / Retry AI Notes
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Private Recording Player */}
      {data.recordings.some((r) => r.signedAccessEndpoint) && (
        <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-4 space-y-2">
          <div className="text-xs font-semibold text-[#323338]">Private Recording Playback</div>
          {data.recordings.map((r) =>
            r.signedAccessEndpoint ? (
              <div key={r.id} className="space-y-1">
                <div className="text-[11px] text-[#676879]">{r.title}</div>
                <audio controls src={r.signedAccessEndpoint} className="w-full" />
              </div>
            ) : null,
          )}
        </div>
      )}

      {/* AI Meeting Minutes */}
      {data.summary && (
        <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#323338]">AI Executive Summary</h2>
            <span className="text-[11px] text-[#676879] font-mono">{data.summary.model_used}</span>
          </div>
          <p className="text-xs text-[#323338] leading-relaxed">
            {data.summary.executive_summary}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <div className="font-semibold text-[#323338] mb-1">Discussion Topics</div>
              <ul className="list-disc pl-4 space-y-0.5 text-[#676879]">
                {(data.summary.discussion_topics ?? []).map((t, i) => <li key={i}>{t}</li>)}
              </ul>
            </div>
            <div>
              <div className="font-semibold text-[#323338] mb-1">Key Points</div>
              <ul className="list-disc pl-4 space-y-0.5 text-[#676879]">
                {(data.summary.key_points ?? []).map((k, i) => <li key={i}>{k}</li>)}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Decisions & Action Items */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#323338]">
            Decisions ({data.decisions.length})
          </h2>
          {data.decisions.length === 0 ? (
            <p className="text-xs text-[#9699a6]">No decisions extracted yet.</p>
          ) : (
            <div className="space-y-2">
              {data.decisions.map((d) => (
                <div key={d.id} className="rounded border border-[#e6e9ef] p-3 text-xs space-y-1">
                  <div className="text-[#323338]">{d.statement}</div>
                  <div className="flex gap-2 text-[10.5px] uppercase font-semibold">
                    <span className="text-[#0073ea]">
                      {d.confidence_label === "confirmed" ? "Confirmed" : "AI Suggested"}
                    </span>
                    <span className="text-[#676879]">{d.status}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#323338]">
            Action Items ({data.actionItems.length})
          </h2>
          {data.actionItems.length === 0 ? (
            <p className="text-xs text-[#9699a6]">No action items extracted yet.</p>
          ) : (
            <div className="space-y-2">
              {data.actionItems.map((item) => (
                <div key={item.id} className="rounded border border-[#e6e9ef] p-3 text-xs space-y-2">
                  <div className="font-semibold text-[#323338]">{item.title}</div>
                  <div className="text-[#676879] text-[11px]">
                    Owner: {item.suggested_owner_name || "Unassigned"} · Priority: {item.suggested_priority}
                  </div>
                  {item.approval_status === "pending" && isAdmin ? (
                    <div className="flex gap-2">
                      <Button size="sm" variant="primary" onClick={() => void handleReview(item.id, "approve")}>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve → Task
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => void handleReview(item.id, "reject")}>
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </Button>
                    </div>
                  ) : (
                    <span className="inline-block rounded bg-[#f5f6f8] px-2 py-0.5 text-[10.5px] font-semibold uppercase">
                      {item.approval_status}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Transcript Segments */}
      <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-5 space-y-3">
        <h2 className="text-sm font-semibold text-[#323338]">
          Timestamped Transcript ({data.segments.length} segments)
        </h2>
        {data.segments.length === 0 ? (
          <p className="text-xs text-[#9699a6]">No transcript segments available yet.</p>
        ) : (
          <div className="divide-y divide-[#e6e9ef] max-h-96 overflow-y-auto">
            {data.segments.map((s) => (
              <div key={s.id} className="py-2.5 flex items-start gap-3 text-xs">
                <span className="font-mono text-[11px] text-[#0073ea] shrink-0">
                  {fmtMs(s.start_ms)}
                </span>
                <div className="space-y-0.5">
                  <div className="font-semibold text-[#323338]">
                    {s.speaker_label}{" "}
                    {!s.speaker_verified && (
                      <span className="text-[10px] font-normal text-[#9699a6]">
                        (unverified speaker)
                      </span>
                    )}
                  </div>
                  <div className="text-[#4f5260]">{s.text}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Jobs & Audit History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-5 space-y-2">
          <h2 className="text-sm font-semibold text-[#323338]">Processing Jobs</h2>
          {data.jobs.map((j) => (
            <div key={j.id} className="text-xs border-b border-[#e6e9ef] py-2 last:border-0">
              <div className="font-medium text-[#323338]">
                {j.job_type} — <span className="uppercase">{j.status}</span>
              </div>
              {j.error_message && (
                <div className="text-red-600 text-[11px] mt-0.5">{j.error_message}</div>
              )}
            </div>
          ))}
        </div>

        <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-5 space-y-2">
          <h2 className="text-sm font-semibold text-[#323338]">Audit Logs</h2>
          {data.auditLogs.map((a) => (
            <div key={a.id} className="text-xs border-b border-[#e6e9ef] py-2 last:border-0 flex justify-between gap-2">
              <span className="text-[#323338]">{a.details}</span>
              <span className="text-[10.5px] text-[#9699a6] shrink-0">{formatShortDate(a.created_at)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
