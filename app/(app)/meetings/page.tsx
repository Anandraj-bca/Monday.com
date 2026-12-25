"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  FileAudio,
  FileText,
  LayoutDashboard,
  Mic,
  Plug,
  Search,
  Sparkles,
  Upload,
  Users,
  Video,
  XCircle,
} from "lucide-react";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { useToast } from "@/hooks/useToast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InPersonRecorderModal } from "@/components/meetings/InPersonRecorderModal";
import { UploadRecordingModal } from "@/components/meetings/UploadRecordingModal";
import { formatShortDate } from "@/lib/utils/dates";
import { getMeetingSlug } from "@/lib/utils/slugs";
import type { MeetingIntegrationStatus } from "@/types/meetings";

type TabId =
  | "overview"
  | "meetings"
  | "notes"
  | "transcripts"
  | "actions"
  | "participants"
  | "search"
  | "integrations";

interface MeetingListItem {
  id: string;
  title: string;
  platform: string;
  status: string;
  duration_seconds: number;
  visibility: string;
  consent_confirmed: boolean;
  created_at: string;
  participants: Array<{ display_name: string; email: string; consent_given: boolean }>;
  summary: {
    executive_summary: string;
    discussion_topics: string[];
    unresolved_questions: string[];
  } | null;
}

interface ActionItemRow {
  id: string;
  meeting_id: string;
  title: string;
  description: string;
  suggested_owner_name: string;
  suggested_priority: string;
  suggested_due_date: string | null;
  confidence_label: "confirmed" | "ai_suggested";
  approval_status: "pending" | "approved" | "rejected";
  linked_task_id: string | null;
}

const TABS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "meetings", label: "All Meetings", icon: Video },
  { id: "notes", label: "Meeting Notes", icon: FileText },
  { id: "transcripts", label: "Transcripts", icon: FileAudio },
  { id: "actions", label: "Action Items", icon: ClipboardList },
  { id: "participants", label: "Participants", icon: Users },
  { id: "search", label: "Search", icon: Search },
  { id: "integrations", label: "Integrations & Settings", icon: Plug },
];

const STATUS_BADGE: Record<string, string> = {
  ready: "bg-[#00c875]/15 text-[#037f4c]",
  processing: "bg-[#eef5ff] text-[#0073ea]",
  uploaded: "bg-amber-100 text-amber-800",
  failed: "bg-red-100 text-red-700",
  scheduled: "bg-[#f5f6f8] text-[#676879]",
  recording: "bg-red-100 text-red-700",
  archived: "bg-[#f5f6f8] text-[#676879]",
};

export default function MeetingIntelligencePage() {
  const { state, currentUser, refreshState } = useWorkspaceStore();
  const { toast } = useToast();
  const router = useRouter();

  const [tab, setTab] = useState<TabId>("overview");
  const [meetings, setMeetings] = useState<MeetingListItem[]>([]);
  const [actionItems, setActionItems] = useState<ActionItemRow[]>([]);
  const [integrations, setIntegrations] = useState<MeetingIntegrationStatus[]>([]);
  const [migrationPending, setMigrationPending] = useState(false);
  const [recorderOpen, setRecorderOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchAnswer, setSearchAnswer] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  const isAdmin =
    currentUser?.role === "admin" || currentUser?.role === "super_admin";

  const loadData = useCallback(async () => {
    try {
      const [mRes, iRes] = await Promise.all([
        fetch("/api/meetings"),
        fetch("/api/meetings/integrations"),
      ]);
      const mData = (await mRes.json()) as {
        meetings?: MeetingListItem[];
        actionItems?: ActionItemRow[];
        migrationPending?: boolean;
      };
      const iData = (await iRes.json()) as {
        integrations?: MeetingIntegrationStatus[];
      };
      setMeetings(mData.meetings ?? []);
      setActionItems(mData.actionItems ?? []);
      setMigrationPending(Boolean(mData.migrationPending));
      setIntegrations(iData.integrations ?? []);
    } catch {
      // Keep UI resilient
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void loadData(), 0);
    return () => clearTimeout(t);
  }, [loadData]);

  const handleReviewAction = async (
    meetingId: string,
    itemId: string,
    action: "approve" | "reject",
  ) => {
    const primaryBoard = state?.boards[0];
    const primaryGroup = state?.groups.find((g) => g.boardId === primaryBoard?.id);
    const res = await fetch(`/api/meetings/${meetingId}/action-items/${itemId}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        boardId: primaryBoard?.id,
        groupId: primaryGroup?.id,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      toast({
        title: "Action failed",
        description: data.error ?? "Administrator approval required.",
        variant: "error",
      });
      return;
    }
    toast({
      title: action === "approve" ? "Task created on board" : "Action item rejected",
      variant: "success",
    });
    await Promise.all([loadData(), refreshState()]);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    setSearchAnswer(null);
    try {
      const res = await fetch("/api/meetings/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: searchQuery.trim() }),
      });
      const data = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok) {
        toast({ title: "Search failed", description: data.error, variant: "error" });
        return;
      }
      setSearchAnswer(data.answer ?? "No results returned.");
    } finally {
      setSearching(false);
    }
  };

  const pendingActions = actionItems.filter((a) => a.approval_status === "pending");
  const allParticipants = meetings.flatMap((m) =>
    (m.participants ?? []).map((p) => ({ ...p, meetingTitle: m.title, meetingId: m.id })),
  );

  return (
    <div className="flex-1 overflow-y-auto bg-[#fafbfc] flex flex-col">
      {/* Module Header */}
      <div className="bg-white border-b border-[#e6e9ef] px-5 sm:px-7 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#eef5ff] flex items-center justify-center text-[#0073ea]">
              <Mic className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0073ea]">
                Vimi Magic · AI Meeting Intelligence
              </div>
              <h1 className="text-xl font-semibold text-[#323338]">
                Meeting Intelligence
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => setUploadOpen(true)}>
              <Upload className="h-3.5 w-3.5" />
              Upload Audio / Video
            </Button>
            <Button variant="primary" onClick={() => setRecorderOpen(true)}>
              <Mic className="h-3.5 w-3.5" />
              Record In-Person
            </Button>
          </div>
        </div>

        {/* Subsections Navigation Bar */}
        <div className="flex items-center gap-1 overflow-x-auto">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? "border-[#0073ea] text-[#0073ea]"
                    : "border-transparent text-[#676879] hover:text-[#323338]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Migration Notice */}
      {migrationPending && (
        <div className="mx-5 sm:mx-7 mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
          <div>
            <strong>Database migration pending:</strong> Apply{" "}
            <code>supabase/migrations/202612250004_vimi_meeting_intelligence.sql</code>{" "}
            in the Supabase SQL Editor to activate persistent meeting storage, transcripts, AI minutes, and background job queues.
          </div>
        </div>
      )}

      {/* Active Subsection Content */}
      <div className="p-5 sm:p-7 pb-20 space-y-5">
        {tab === "overview" && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-4">
                <div className="text-xs font-medium text-[#676879]">Authorized Meetings</div>
                <div className="mt-1 text-2xl font-bold text-[#323338]">{meetings.length}</div>
              </div>
              <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-4">
                <div className="text-xs font-medium text-[#676879]">AI Notes Ready</div>
                <div className="mt-1 text-2xl font-bold text-[#00c875]">
                  {meetings.filter((m) => m.status === "ready").length}
                </div>
              </div>
              <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-4">
                <div className="text-xs font-medium text-[#676879]">Pending Task Approvals</div>
                <div className="mt-1 text-2xl font-bold text-[#fdab3d]">
                  {pendingActions.length}
                </div>
              </div>
              <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-4">
                <div className="text-xs font-medium text-[#676879]">Connected Providers</div>
                <div className="mt-1 text-2xl font-bold text-[#0073ea]">
                  {integrations.filter((i) => i.configured).length} / {integrations.length || 3}
                </div>
              </div>
            </div>

            <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[#323338]">Recent Meetings</h2>
              {meetings.length === 0 ? (
                <p className="text-xs text-[#9699a6]">
                  No meetings recorded yet. Use <strong>Record In-Person</strong> or{" "}
                  <strong>Upload Audio / Video</strong> to capture your first AI-analyzed meeting.
                </p>
              ) : (
                <div className="divide-y divide-[#e6e9ef]">
                  {meetings.slice(0, 6).map((m) => (
                    <Link
                      key={m.id}
                      href={`/meetings/${getMeetingSlug(m, meetings)}`}
                      className="py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-[#f8f9fc] px-2 -mx-2 rounded"
                    >
                      <div>
                        <div className="text-sm font-semibold text-[#323338]">{m.title}</div>
                        <div className="text-xs text-[#676879]">
                          {m.platform.replace("_", " ").toUpperCase()} · {formatShortDate(m.created_at)}
                        </div>
                      </div>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${STATUS_BADGE[m.status] ?? STATUS_BADGE.scheduled}`}>
                        {m.status}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {tab === "meetings" && (
          <div className="rounded-[10px] border border-[#d0d4e4] bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#f8f9fc] text-[#676879] border-b border-[#e6e9ef]">
                  <tr>
                    <th className="px-4 py-2.5">Meeting</th>
                    <th className="px-4 py-2.5">Platform</th>
                    <th className="px-4 py-2.5">Visibility</th>
                    <th className="px-4 py-2.5">Consent</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e6e9ef]">
                  {meetings.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-[#9699a6]">
                        No authorized meetings yet.
                      </td>
                    </tr>
                  ) : (
                    meetings.map((m) => (
                      <tr key={m.id} className="hover:bg-[#f8f9fc]">
                        <td className="px-4 py-3 font-semibold text-[#0073ea]">
                          <Link href={`/meetings/${getMeetingSlug(m, meetings)}`} className="hover:underline">
                            {m.title}
                          </Link>
                        </td>
                        <td className="px-4 py-3 uppercase text-[#676879]">
                          {m.platform.replace("_", " ")}
                        </td>
                        <td className="px-4 py-3 capitalize text-[#676879]">{m.visibility}</td>
                        <td className="px-4 py-3">
                          {m.consent_confirmed ? (
                            <span className="text-emerald-700 font-medium">Confirmed</span>
                          ) : (
                            <span className="text-amber-700">Pending</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold uppercase ${STATUS_BADGE[m.status] ?? STATUS_BADGE.scheduled}`}>
                            {m.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[#676879]">{formatShortDate(m.created_at)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "notes" && (
          <div className="space-y-4">
            {meetings.filter((m) => m.summary).length === 0 ? (
              <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-6 text-center text-xs text-[#9699a6]">
                No processed AI meeting notes yet.
              </div>
            ) : (
              meetings
                .filter((m) => m.summary)
                .map((m) => (
                  <div key={m.id} className="rounded-[10px] border border-[#d0d4e4] bg-white p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <Link href={`/meetings/${getMeetingSlug(m, meetings)}`} className="text-sm font-semibold text-[#0073ea] hover:underline">
                        {m.title}
                      </Link>
                      <span className="text-[11px] text-[#676879]">{formatShortDate(m.created_at)}</span>
                    </div>
                    <p className="text-xs text-[#323338] leading-relaxed">
                      {m.summary?.executive_summary}
                    </p>
                  </div>
                ))
            )}
          </div>
        )}

        {tab === "transcripts" && (
          <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#323338]">Meeting Transcripts</h2>
            <p className="text-xs text-[#676879]">
              Open any meeting record below to search timestamped segments, correct speaker labels, edit transcript text, and export.
            </p>
            <div className="divide-y divide-[#e6e9ef]">
              {meetings.map((m) => (
                <Link
                  key={m.id}
                  href={`/meetings/${getMeetingSlug(m, meetings)}`}
                  className="py-2.5 flex items-center justify-between text-xs hover:text-[#0073ea]"
                >
                  <span className="font-medium">{m.title}</span>
                  <span className="text-[#676879] uppercase">{m.status}</span>
                </Link>
              ))}
              {meetings.length === 0 && (
                <div className="py-4 text-xs text-[#9699a6]">No transcripts available yet.</div>
              )}
            </div>
          </div>
        )}

        {tab === "actions" && (
          <div className="rounded-[10px] border border-[#d0d4e4] bg-white overflow-hidden">
            <div className="border-b border-[#e6e9ef] bg-[#f8f9fc] px-5 py-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-[#323338]">
                Meeting Action Items ({actionItems.length})
              </span>
              <span className="text-[11px] text-[#676879]">
                Admin / Super Admin approval required before creating board tasks
              </span>
            </div>
            <div className="divide-y divide-[#e6e9ef]">
              {actionItems.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#9699a6]">
                  No action items extracted yet.
                </div>
              ) : (
                actionItems.map((item) => (
                  <div key={item.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#323338]">{item.title}</span>
                        <span className="rounded bg-[#eef5ff] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#0073ea]">
                          {item.confidence_label === "confirmed" ? "Confirmed" : "AI Suggested"}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#676879]">
                        Suggested Owner: {item.suggested_owner_name || "Unassigned"} · Priority:{" "}
                        {item.suggested_priority} · Due: {item.suggested_due_date || "TBD"}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {item.approval_status === "pending" && isAdmin ? (
                        <>
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => void handleReviewAction(item.meeting_id, item.id, "approve")}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve → Task
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleReviewAction(item.meeting_id, item.id, "reject")}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </Button>
                        </>
                      ) : (
                        <span className="rounded px-2 py-0.5 text-[11px] font-semibold uppercase bg-[#f5f6f8] text-[#323338]">
                          {item.approval_status}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === "participants" && (
          <div className="rounded-[10px] border border-[#d0d4e4] bg-white overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#f8f9fc] text-[#676879] border-b border-[#e6e9ef]">
                <tr>
                  <th className="px-4 py-2.5">Participant</th>
                  <th className="px-4 py-2.5">Email</th>
                  <th className="px-4 py-2.5">Meeting</th>
                  <th className="px-4 py-2.5">Consent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e6e9ef]">
                {allParticipants.map((p, idx) => (
                  <tr key={idx}>
                    <td className="px-4 py-2.5 font-medium text-[#323338]">{p.display_name}</td>
                    <td className="px-4 py-2.5 text-[#676879]">{p.email || "—"}</td>
                    <td className="px-4 py-2.5">
                      <Link
                        href={`/meetings/${getMeetingSlug(
                          { id: p.meetingId, title: p.meetingTitle },
                          meetings,
                        )}`}
                        className="text-[#0073ea] hover:underline"
                      >
                        {p.meetingTitle}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5">
                      {p.consent_given ? (
                        <span className="text-emerald-700 font-medium">Given</span>
                      ) : (
                        <span className="text-amber-700">Pending</span>
                      )}
                    </td>
                  </tr>
                ))}
                {allParticipants.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-[#9699a6]">
                      No participants logged yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === "search" && (
          <div className="rounded-[10px] border border-[#d0d4e4] bg-white p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#323338]">
              <Sparkles className="h-4 w-4 text-[#0073ea]" />
              Permission-Scoped AI Meeting Search
            </div>
            <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2">
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ask: What decisions were made in the last VIMORA meeting?"
                className="flex-1"
              />
              <Button type="submit" variant="primary" disabled={searching}>
                {searching ? "Searching..." : "Ask AI"}
              </Button>
            </form>
            <div className="flex flex-wrap gap-1.5">
              {[
                "Who was assigned the sponsorship report?",
                "What deadlines were discussed?",
                "Which decisions are still unresolved?",
              ].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setSearchQuery(sample)}
                  className="rounded-full border border-[#d0d4e4] px-3 py-1 text-[11px] text-[#323338] hover:bg-[#eef5ff] cursor-pointer"
                >
                  {sample}
                </button>
              ))}
            </div>
            {searchAnswer && (
              <div className="rounded-lg border border-[#e6e9ef] bg-[#fafbfc] p-4 text-xs text-[#323338] whitespace-pre-wrap leading-relaxed">
                {searchAnswer}
              </div>
            )}
          </div>
        )}

        {tab === "integrations" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {integrations.map((intg) => (
              <div
                key={intg.provider}
                className="rounded-[10px] border border-[#d0d4e4] bg-white p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#323338]">{intg.label}</h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold uppercase ${
                      intg.configured
                        ? "bg-[#00c875]/15 text-[#037f4c]"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {intg.configured ? intg.status : "Setup Required"}
                  </span>
                </div>
                <div className="space-y-1 text-[11.5px] text-[#323338]">
                  <div className="font-semibold text-[#676879]">Capabilities</div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {intg.capabilities.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-1 text-[11px] text-[#676879]">
                  <div className="font-semibold">Provider Limitations</div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {intg.limitations.map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                </div>
                {!intg.configured && (
                  <div className="rounded bg-[#f8f9fc] border border-[#e6e9ef] p-2.5 text-[11px] text-[#323338]">
                    Add in Vercel Env Vars:
                    <div className="font-mono mt-1 text-[10.5px] text-[#0060b9]">
                      {intg.missingEnvVars.join(", ")}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <InPersonRecorderModal
        open={recorderOpen}
        onClose={() => setRecorderOpen(false)}
        boardId={state?.boards[0]?.id ?? null}
        onCompleted={(id) => {
          const matched = meetings.find((m) => m.id === id);
          router.push(
            matched
              ? `/meetings/${getMeetingSlug(matched, meetings)}`
              : `/meetings/${id}`,
          );
        }}
      />
      <UploadRecordingModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        boardId={state?.boards[0]?.id ?? null}
        onCompleted={(id) => {
          const matched = meetings.find((m) => m.id === id);
          router.push(
            matched
              ? `/meetings/${getMeetingSlug(matched, meetings)}`
              : `/meetings/${id}`,
          );
        }}
      />
    </div>
  );
}
