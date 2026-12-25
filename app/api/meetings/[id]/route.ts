import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSuperAdminRole, requireAuthenticatedProfile } from "@/lib/services/rbac-server";
import { canUserAccessMeeting } from "@/lib/services/meeting-access";
import { findMeetingBySlugOrId, getMeetingSlug, isUuid } from "@/lib/utils/slugs";

async function resolveMeetingId(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  idOrSlug: string,
): Promise<{ id: string; slug: string } | null> {
  const { data: allMeetings } = await admin
    .from("meetings")
    .select("id, title");
  const rows = (allMeetings ?? []) as Array<{ id: string; title: string }>;
  const matched = isUuid(idOrSlug)
    ? rows.find((m) => m.id === idOrSlug)
    : findMeetingBySlugOrId(rows, idOrSlug);
  if (!matched) return null;
  return { id: matched.id, slug: getMeetingSlug(matched, rows) };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const { id: idOrSlug } = await context.params;
  const admin = createSupabaseAdminClient();
  const resolved = await resolveMeetingId(admin, idOrSlug);
  if (!resolved) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }
  const id = resolved.id;

  const [
    meetingRes,
    participantsRes,
    permissionsRes,
    recordingsRes,
    transcriptRes,
    segmentsRes,
    summaryRes,
    decisionsRes,
    actionItemsRes,
    jobsRes,
    auditRes,
  ] = await Promise.all([
    admin.from("meetings").select("*").eq("id", id).maybeSingle(),
    admin.from("meeting_participants").select("*").eq("meeting_id", id),
    admin.from("meeting_permissions").select("*").eq("meeting_id", id),
    admin.from("meeting_recordings").select("*").eq("meeting_id", id).order("recorded_at", { ascending: false }),
    admin.from("meeting_transcripts").select("*").eq("meeting_id", id).maybeSingle(),
    admin.from("transcript_segments").select("*").eq("meeting_id", id).order("segment_index"),
    admin.from("meeting_summaries").select("*").eq("meeting_id", id).maybeSingle(),
    admin.from("meeting_decisions").select("*").eq("meeting_id", id).order("created_at"),
    admin.from("meeting_action_items").select("*").eq("meeting_id", id).order("created_at"),
    admin.from("meeting_processing_jobs").select("*").eq("meeting_id", id).order("created_at", { ascending: false }),
    admin.from("meeting_audit_logs").select("*").eq("meeting_id", id).order("created_at", { ascending: false }).limit(50),
  ]);

  if (!meetingRes.data) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }

  const allowed = canUserAccessMeeting({
    role: auth.context.profile.role,
    userId: auth.context.userId,
    meeting: meetingRes.data,
    participantProfileIds: (participantsRes.data ?? [])
      .map((p) => String(p.profile_id ?? ""))
      .filter(Boolean),
    permittedProfileIds: (permissionsRes.data ?? []).map((p) => p.profile_id),
  });

  if (!allowed) {
    return NextResponse.json(
      { error: "You do not have permission to view this meeting." },
      { status: 403 },
    );
  }

  await admin.from("meeting_audit_logs").insert({
    meeting_id: id,
    actor_id: auth.context.userId,
    action: "meeting_viewed",
    details: `${auth.context.profile.fullName} accessed meeting record`,
  });

  return NextResponse.json({
    ok: true,
    slug: resolved.slug,
    meeting: meetingRes.data,
    participants: participantsRes.data ?? [],
    recordings: (recordingsRes.data ?? []).map((r) => ({
      ...r,
      signedAccessEndpoint: r.storage_path
        ? `/api/meetings/recording-url?path=${encodeURIComponent(r.storage_path)}&meetingId=${encodeURIComponent(id)}`
        : null,
    })),
    transcript: transcriptRes.data ?? null,
    segments: segmentsRes.data ?? [],
    summary: summaryRes.data ?? null,
    decisions: decisionsRes.data ?? [],
    actionItems: actionItemsRes.data ?? [],
    jobs: jobsRes.data ?? [],
    auditLogs: auditRes.data ?? [],
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const { id: idOrSlug } = await context.params;
  const admin = createSupabaseAdminClient();
  const resolved = await resolveMeetingId(admin, idOrSlug);
  if (!resolved) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }
  const id = resolved.id;
  const { data: meeting } = await admin
    .from("meetings")
    .select("id, created_by, title")
    .eq("id", id)
    .maybeSingle();

  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }

  if (
    !isSuperAdminRole(auth.context.profile.role) &&
    meeting.created_by !== auth.context.userId
  ) {
    return NextResponse.json(
      { error: "Only the meeting owner or Super Admin can delete this meeting." },
      { status: 403 },
    );
  }

  const { data: recs } = await admin
    .from("meeting_recordings")
    .select("storage_path")
    .eq("meeting_id", id);

  const storagePaths = (recs ?? [])
    .map((r) => r.storage_path as string | null)
    .filter((p): p is string => Boolean(p));

  if (storagePaths.length > 0) {
    await admin.storage.from("meeting-recordings").remove(storagePaths);
  }

  await admin.from("meetings").delete().eq("id", id);

  return NextResponse.json({ ok: true, deleted: true });
}
