import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAuthenticatedProfile } from "@/lib/services/rbac-server";
import { canUserAccessMeeting } from "@/lib/services/meeting-access";
import { searchMeetingsWithGemini } from "@/lib/services/meeting-ai-service";
import { meetingSearchSchema } from "@/lib/validations/meetings";

export async function POST(request: Request) {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = meetingSearchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Enter a search query" },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const [meetingsRes, participantsRes, permissionsRes, summariesRes, decisionsRes, actionsRes, transcriptsRes] =
    await Promise.all([
      admin.from("meetings").select("*").order("created_at", { ascending: false }).limit(50),
      admin.from("meeting_participants").select("meeting_id, profile_id"),
      admin.from("meeting_permissions").select("meeting_id, profile_id"),
      admin.from("meeting_summaries").select("meeting_id, executive_summary"),
      admin.from("meeting_decisions").select("meeting_id, statement, status"),
      admin.from("meeting_action_items").select("meeting_id, title, suggested_owner_name, suggested_due_date, approval_status"),
      admin.from("meeting_transcripts").select("meeting_id, full_text"),
    ]);

  const partsByMeeting = new Map<string, string[]>();
  for (const p of participantsRes.data ?? []) {
    if (!p.profile_id) continue;
    const arr = partsByMeeting.get(p.meeting_id) ?? [];
    arr.push(p.profile_id);
    partsByMeeting.set(p.meeting_id, arr);
  }
  const permsByMeeting = new Map<string, string[]>();
  for (const p of permissionsRes.data ?? []) {
    const arr = permsByMeeting.get(p.meeting_id) ?? [];
    arr.push(p.profile_id);
    permsByMeeting.set(p.meeting_id, arr);
  }

  const authorized = (meetingsRes.data ?? []).filter((m) =>
    canUserAccessMeeting({
      role: auth.context.profile.role,
      userId: auth.context.userId,
      meeting: m,
      participantProfileIds: partsByMeeting.get(m.id) ?? [],
      permittedProfileIds: permsByMeeting.get(m.id) ?? [],
    }),
  );

  if (authorized.length === 0) {
    return NextResponse.json({
      ok: true,
      answer: "No authorized meetings were found for your account yet.",
      matchedMeetings: [],
    });
  }

  const sumMap = new Map((summariesRes.data ?? []).map((s) => [s.meeting_id, s.executive_summary]));
  const transMap = new Map((transcriptsRes.data ?? []).map((t) => [t.meeting_id, t.full_text]));

  const context = authorized.slice(0, 20).map((m) => ({
    id: m.id,
    title: m.title,
    createdAt: m.created_at,
    summary: sumMap.get(m.id) ?? "",
    decisions: (decisionsRes.data ?? [])
      .filter((d) => d.meeting_id === m.id)
      .map((d) => `[${d.status}] ${d.statement}`),
    actionItems: (actionsRes.data ?? [])
      .filter((a) => a.meeting_id === m.id)
      .map((a) => `${a.title} (Owner: ${a.suggested_owner_name || "Unassigned"}, Due: ${a.suggested_due_date || "TBD"}, ${a.approval_status})`),
    transcriptExcerpt: (transMap.get(m.id) ?? "").slice(0, 2000),
  }));

  try {
    const result = await searchMeetingsWithGemini({
      query: parsed.data.query,
      meetingsContext: context,
    });
    return NextResponse.json({
      ok: true,
      answer: result.answer,
      modelUsed: result.modelUsed,
      matchedMeetings: authorized.slice(0, 10).map((m) => ({ id: m.id, title: m.title })),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Meeting search failed" },
      { status: 500 },
    );
  }
}
