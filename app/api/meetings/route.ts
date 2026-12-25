import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAuthenticatedProfile } from "@/lib/services/rbac-server";
import { canUserAccessMeeting } from "@/lib/services/meeting-access";
import { parsePlainTranscriptIntoSegments } from "@/lib/services/meeting-ai-service";
import { createMeetingSchema } from "@/lib/validations/meetings";

export async function GET() {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const admin = createSupabaseAdminClient();
  const [meetingsRes, participantsRes, permissionsRes, summariesRes, actionItemsRes, jobsRes] =
    await Promise.all([
      admin.from("meetings").select("*").order("created_at", { ascending: false }),
      admin.from("meeting_participants").select("*"),
      admin.from("meeting_permissions").select("*"),
      admin.from("meeting_summaries").select("*"),
      admin.from("meeting_action_items").select("*").order("created_at", { ascending: false }),
      admin.from("meeting_processing_jobs").select("*").order("created_at", { ascending: false }),
    ]);

  if (meetingsRes.error) {
    return NextResponse.json({
      meetings: [],
      migrationPending: true,
      error: meetingsRes.error.message,
    });
  }

  const partsByMeeting = new Map<string, Array<Record<string, unknown>>>();
  for (const p of participantsRes.data ?? []) {
    const arr = partsByMeeting.get(p.meeting_id) ?? [];
    arr.push(p);
    partsByMeeting.set(p.meeting_id, arr);
  }

  const permsByMeeting = new Map<string, string[]>();
  for (const perm of permissionsRes.data ?? []) {
    const arr = permsByMeeting.get(perm.meeting_id) ?? [];
    arr.push(perm.profile_id);
    permsByMeeting.set(perm.meeting_id, arr);
  }

  const accessible = (meetingsRes.data ?? []).filter((m) =>
    canUserAccessMeeting({
      role: auth.context.profile.role,
      userId: auth.context.userId,
      meeting: m,
      participantProfileIds: (partsByMeeting.get(m.id) ?? [])
        .map((p) => String(p.profile_id ?? ""))
        .filter(Boolean),
      permittedProfileIds: permsByMeeting.get(m.id) ?? [],
    }),
  );

  const accessibleIds = new Set(accessible.map((m) => m.id));
  const summaryMap = new Map(
    (summariesRes.data ?? []).map((s) => [s.meeting_id, s]),
  );

  return NextResponse.json({
    ok: true,
    meetings: accessible.map((m) => ({
      ...m,
      participants: partsByMeeting.get(m.id) ?? [],
      summary: summaryMap.get(m.id) ?? null,
    })),
    actionItems: (actionItemsRes.data ?? []).filter((a) =>
      accessibleIds.has(a.meeting_id),
    ),
    jobs: (jobsRes.data ?? []).filter((j) => accessibleIds.has(j.meeting_id)),
  });
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = createMeetingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid meeting payload" },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: ws } = await admin.from("workspaces").select("id").limit(1).single();
  if (!ws) {
    return NextResponse.json({ error: "Workspace missing" }, { status: 404 });
  }

  const hasTranscript = Boolean(parsed.data.transcriptText.trim());
  const { data: meeting, error } = await admin
    .from("meetings")
    .insert({
      workspace_id: ws.id,
      board_id: parsed.data.boardId,
      title: parsed.data.title,
      description: parsed.data.description,
      platform: parsed.data.platform,
      status: hasTranscript ? "uploaded" : "scheduled",
      duration_seconds: parsed.data.durationSeconds,
      consent_confirmed: parsed.data.consentConfirmed,
      consent_note: parsed.data.consentNote,
      visibility: parsed.data.visibility,
      retention_days: parsed.data.retentionDays,
      created_by: auth.context.userId,
    })
    .select()
    .single();

  if (error || !meeting) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create meeting" },
      { status: 500 },
    );
  }

  // Always add creator as host participant
  const participantRows = [
    {
      meeting_id: meeting.id,
      profile_id: auth.context.userId,
      display_name: auth.context.profile.fullName,
      email: auth.context.email,
      role_in_meeting: "host",
      consent_given: true,
    },
    ...parsed.data.participants.map((p) => ({
      meeting_id: meeting.id,
      profile_id: p.profileId,
      display_name: p.displayName,
      email: p.email,
      role_in_meeting: "participant",
      consent_given: p.consentGiven,
    })),
  ];

  await admin.from("meeting_participants").insert(participantRows);

  if (hasTranscript) {
    const parsedSegments = parsePlainTranscriptIntoSegments(parsed.data.transcriptText);
    const { data: transcript } = await admin
      .from("meeting_transcripts")
      .insert({
        meeting_id: meeting.id,
        language: "en",
        status: "ready",
        full_text: parsed.data.transcriptText.trim(),
        source_engine: "manual_upload",
      })
      .select()
      .single();

    if (transcript && parsedSegments.length > 0) {
      await admin.from("transcript_segments").insert(
        parsedSegments.map((s) => ({
          transcript_id: transcript.id,
          meeting_id: meeting.id,
          segment_index: s.segmentIndex,
          speaker_label: s.speakerLabel,
          speaker_verified: false,
          start_ms: s.startMs,
          end_ms: s.endMs,
          text: s.text,
        })),
      );
    }

    await admin.from("meeting_processing_jobs").insert({
      meeting_id: meeting.id,
      job_type: "extract_insights",
      status: "queued",
      attempts: 0,
      max_attempts: 3,
    });
  }

  await admin.from("meeting_audit_logs").insert({
    meeting_id: meeting.id,
    actor_id: auth.context.userId,
    action: "meeting_created",
    details: `${auth.context.profile.fullName} created meeting "${meeting.title}" (${meeting.platform}, consent confirmed)`,
  });

  return NextResponse.json({ ok: true, meeting });
}
