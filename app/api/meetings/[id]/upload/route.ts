import { basename } from "node:path";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAuthenticatedProfile } from "@/lib/services/rbac-server";
import { canUserAccessMeeting } from "@/lib/services/meeting-access";

const MAX_MEDIA_BYTES = 50 * 1024 * 1024; // 50 MB private upload cap

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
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

  const formData = await request.formData();
  const file = formData.get("file");
  const consentConfirmed = formData.get("consentConfirmed") === "true";

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Media file is required." }, { status: 400 });
  }
  if (!consentConfirmed && !meeting.consent_confirmed) {
    return NextResponse.json(
      { error: "Participant consent must be confirmed before uploading recordings." },
      { status: 400 },
    );
  }
  if (file.size > MAX_MEDIA_BYTES) {
    return NextResponse.json(
      { error: "Recording exceeds the 50 MB upload limit." },
      { status: 400 },
    );
  }

  const safeName = basename(file.name).replace(/[^a-zA-Z0-9._-]/g, "_");
  const storagePath = `${meeting.workspace_id}/${meeting.id}/${randomUUID()}-${safeName}`;
  const bytes = Buffer.from(await file.arrayBuffer());

  const uploadRes = await admin.storage
    .from("meeting-recordings")
    .upload(storagePath, bytes, {
      contentType: file.type || "audio/webm",
      upsert: false,
    });

  if (uploadRes.error) {
    return NextResponse.json({ error: uploadRes.error.message }, { status: 500 });
  }

  const retentionUntil = new Date(
    Date.now() + (meeting.retention_days ?? 365) * 86400 * 1000,
  ).toISOString();

  const { data: recording, error: recErr } = await admin
    .from("meeting_recordings")
    .insert({
      workspace_id: meeting.workspace_id,
      board_id: meeting.board_id,
      meeting_id: meeting.id,
      title: file.name,
      storage_bucket: "meeting-recordings",
      storage_path: storagePath,
      mime_type: file.type || "audio/webm",
      size_bytes: file.size,
      is_private: true,
      uploaded_by: auth.context.userId,
      retention_until: retentionUntil,
      summary: "Uploaded privately — pending AI transcription & analysis.",
    })
    .select()
    .single();

  if (recErr || !recording) {
    return NextResponse.json(
      { error: recErr?.message ?? "Failed to record media metadata" },
      { status: 500 },
    );
  }

  const jobType = (file.type || "").startsWith("video/")
    ? "extract_audio"
    : "transcribe";

  const { data: job } = await admin
    .from("meeting_processing_jobs")
    .insert({
      meeting_id: meeting.id,
      recording_id: recording.id,
      job_type: jobType,
      status: "queued",
      attempts: 0,
      max_attempts: 3,
      payload: { storagePath, mimeType: file.type || "audio/webm", sizeBytes: file.size },
    })
    .select()
    .single();

  await admin
    .from("meetings")
    .update({ status: "uploaded", consent_confirmed: true, updated_at: new Date().toISOString() })
    .eq("id", meeting.id);

  await admin.from("meeting_audit_logs").insert({
    meeting_id: meeting.id,
    actor_id: auth.context.userId,
    action: "recording_uploaded",
    details: `${auth.context.profile.fullName} uploaded private recording "${file.name}" (${Math.round(file.size / 1024)} KB)`,
  });

  return NextResponse.json({ ok: true, recording, job });
}
