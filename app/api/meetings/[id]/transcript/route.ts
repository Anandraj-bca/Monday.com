import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAuthenticatedProfile } from "@/lib/services/rbac-server";
import { canUserAccessMeeting } from "@/lib/services/meeting-access";
import { updateTranscriptSegmentSchema } from "@/lib/validations/meetings";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = updateTranscriptSegmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid transcript edit" },
      { status: 400 },
    );
  }

  const { id } = await context.params;
  const admin = createSupabaseAdminClient();
  const [{ data: meeting }, { data: parts }] = await Promise.all([
    admin.from("meetings").select("*").eq("id", id).maybeSingle(),
    admin.from("meeting_participants").select("profile_id").eq("meeting_id", id),
  ]);

  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }

  const allowed = canUserAccessMeeting({
    role: auth.context.profile.role,
    userId: auth.context.userId,
    meeting,
    participantProfileIds: (parts ?? []).map((p) => String(p.profile_id ?? "")).filter(Boolean),
  });
  if (!allowed) {
    return NextResponse.json({ error: "Access denied" }, { status: 403 });
  }

  const updates: Record<string, unknown> = {};
  if (parsed.data.text !== undefined) updates.text = parsed.data.text;
  if (parsed.data.speakerLabel !== undefined) updates.speaker_label = parsed.data.speakerLabel;
  if (parsed.data.speakerProfileId !== undefined)
    updates.speaker_profile_id = parsed.data.speakerProfileId;
  if (parsed.data.speakerVerified !== undefined)
    updates.speaker_verified = parsed.data.speakerVerified;

  const { data: updated, error } = await admin
    .from("transcript_segments")
    .update(updates)
    .eq("id", parsed.data.segmentId)
    .eq("meeting_id", id)
    .select()
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "Segment not found" },
      { status: 404 },
    );
  }

  await admin
    .from("meeting_transcripts")
    .update({ edited_by: auth.context.userId, edited_at: new Date().toISOString() })
    .eq("meeting_id", id);

  await admin.from("meeting_audit_logs").insert({
    meeting_id: id,
    actor_id: auth.context.userId,
    action: "transcript_edited",
    details: `${auth.context.profile.fullName} updated transcript segment #${updated.segment_index}`,
  });

  return NextResponse.json({ ok: true, segment: updated });
}
