import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAuthenticatedProfile } from "@/lib/services/rbac-server";
import { canUserAccessMeeting } from "@/lib/services/meeting-access";
import {
  generateMeetingMinutesWithGemini,
  transcribeAudioWithGemini,
  type GeneratedTranscriptSegment,
} from "@/lib/services/meeting-ai-service";

const INLINE_AUDIO_LIMIT_BYTES = 12 * 1024 * 1024; // 12 MB safe inline transcription limit

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const { id } = await context.params;
  const admin = createSupabaseAdminClient();
  const [{ data: meeting }, { data: participants }, { data: recordings }] =
    await Promise.all([
      admin.from("meetings").select("*").eq("id", id).maybeSingle(),
      admin.from("meeting_participants").select("*").eq("meeting_id", id),
      admin
        .from("meeting_recordings")
        .select("*")
        .eq("meeting_id", id)
        .order("recorded_at", { ascending: false })
        .limit(1),
    ]);

  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  }

  const allowed = canUserAccessMeeting({
    role: auth.context.profile.role,
    userId: auth.context.userId,
    meeting,
    participantProfileIds: (participants ?? [])
      .map((p) => String(p.profile_id ?? ""))
      .filter(Boolean),
  });
  if (!allowed) {
    return NextResponse.json({ error: "Access denied" }, { status: 403 });
  }

  // Create or grab queued job record
  const { data: job } = await admin
    .from("meeting_processing_jobs")
    .insert({
      meeting_id: id,
      recording_id: recordings?.[0]?.id ?? null,
      job_type: "extract_insights",
      status: "processing",
      attempts: 1,
      max_attempts: 3,
      started_at: new Date().toISOString(),
    })
    .select()
    .single();

  await admin
    .from("meetings")
    .update({ status: "processing", updated_at: new Date().toISOString() })
    .eq("id", id);

  try {
    // 1. Fetch existing transcript segments or transcribe uploaded audio via Gemini
    let { data: segments } = await admin
      .from("transcript_segments")
      .select("*")
      .eq("meeting_id", id)
      .order("segment_index");

    if ((!segments || segments.length === 0) && recordings?.[0]?.storage_path) {
      const rec = recordings[0];
      if ((rec.size_bytes ?? 0) > INLINE_AUDIO_LIMIT_BYTES) {
        throw new Error(
          `Recording (${Math.round((rec.size_bytes ?? 0) / (1024 * 1024))} MB) exceeds the inline 12 MB worker limit. Configure an external transcription worker queue or paste transcript text.`,
        );
      }

      const downloadRes = await admin.storage
        .from(rec.storage_bucket || "meeting-recordings")
        .download(rec.storage_path);
      if (downloadRes.error || !downloadRes.data) {
        throw new Error(downloadRes.error?.message ?? "Failed to read private recording.");
      }

      const base64Audio = Buffer.from(await downloadRes.data.arrayBuffer()).toString("base64");
      const transcription = await transcribeAudioWithGemini({
        base64Audio,
        mimeType: rec.mime_type || "audio/webm",
      });

      const { data: transcript } = await admin
        .from("meeting_transcripts")
        .upsert(
          {
            meeting_id: id,
            language: "en",
            status: "ready",
            full_text: transcription.fullText,
            source_engine: transcription.modelUsed,
          },
          { onConflict: "meeting_id" },
        )
        .select()
        .single();

      if (transcript) {
        await admin.from("transcript_segments").delete().eq("meeting_id", id);
        const inserted = await admin
          .from("transcript_segments")
          .insert(
            transcription.segments.map((s) => ({
              transcript_id: transcript.id,
              meeting_id: id,
              segment_index: s.segmentIndex,
              speaker_label: s.speakerLabel,
              speaker_verified: false,
              start_ms: s.startMs,
              end_ms: s.endMs,
              text: s.text,
            })),
          )
          .select();
        segments = inserted.data ?? [];
      }
    }

    if (!segments || segments.length === 0) {
      throw new Error(
        "No transcript or audio recording available to process. Upload an audio recording or paste transcript text first.",
      );
    }

    const segList: GeneratedTranscriptSegment[] = segments.map((s) => ({
      segmentIndex: s.segment_index,
      speakerLabel: s.speaker_label,
      startMs: s.start_ms,
      endMs: s.end_ms,
      text: s.text,
    }));

    const segIdByIndex = new Map<number, string>(
      segments.map((s) => [s.segment_index, s.id]),
    );

    const participantNames = (participants ?? []).map((p) => p.display_name);
    const minutes = await generateMeetingMinutesWithGemini({
      title: meeting.title,
      participants: participantNames,
      segments: segList,
    });

    await admin.from("meeting_summaries").upsert(
      {
        meeting_id: id,
        executive_summary: minutes.executiveSummary,
        discussion_topics: minutes.discussionTopics,
        key_points: minutes.keyPoints,
        unresolved_questions: minutes.unresolvedQuestions,
        follow_up_recommendations: minutes.followUpRecommendations,
        model_used: minutes.modelUsed,
        generated_at: new Date().toISOString(),
      },
      { onConflict: "meeting_id" },
    );

    // Refresh extracted decisions and pending AI action items cleanly
    await Promise.all([
      admin.from("meeting_decisions").delete().eq("meeting_id", id),
      admin
        .from("meeting_action_items")
        .delete()
        .eq("meeting_id", id)
        .eq("approval_status", "pending"),
    ]);

    if (minutes.decisions.length > 0) {
      await admin.from("meeting_decisions").insert(
        minutes.decisions.map((d) => ({
          meeting_id: id,
          statement: d.statement,
          source_segment_ids: d.sourceSegmentIndices
            .map((idx) => segIdByIndex.get(idx))
            .filter((v): v is string => Boolean(v)),
          confidence_label: d.confidenceLabel,
          status: d.status,
        })),
      );
    }

    if (minutes.actionItems.length > 0) {
      const { data: profiles } = await admin
        .from("profiles")
        .select("id, full_name");

      await admin.from("meeting_action_items").insert(
        minutes.actionItems.map((a) => {
          const matchedOwner = (profiles ?? []).find(
            (p) =>
              a.suggestedOwnerName &&
              p.full_name.toLowerCase().includes(a.suggestedOwnerName.toLowerCase()),
          );
          return {
            meeting_id: id,
            title: a.title,
            description: a.description,
            suggested_owner_id: matchedOwner?.id ?? null,
            suggested_owner_name: a.suggestedOwnerName,
            suggested_priority: a.suggestedPriority,
            suggested_due_date: a.suggestedDueDate,
            source_segment_ids: a.sourceSegmentIndices
              .map((idx) => segIdByIndex.get(idx))
              .filter((v): v is string => Boolean(v)),
            confidence_label: a.confidenceLabel,
            approval_status: "pending",
            board_id: meeting.board_id,
          };
        }),
      );
    }

    await admin
      .from("meetings")
      .update({ status: "ready", updated_at: new Date().toISOString() })
      .eq("id", id);

    if (job) {
      await admin
        .from("meeting_processing_jobs")
        .update({ status: "completed", completed_at: new Date().toISOString() })
        .eq("id", job.id);
    }

    // Notify authorized internal participants
    const notifyRecipientIds = Array.from(
      new Set(
        (participants ?? [])
          .map((p) => p.profile_id as string | null)
          .filter((uid): uid is string => Boolean(uid)),
      ),
    );
    if (notifyRecipientIds.length > 0) {
      await admin.from("notifications").insert(
        notifyRecipientIds.map((recipientId) => ({
          recipient_id: recipientId,
          actor_id: auth.context.userId,
          board_id: meeting.board_id,
          kind: "updated",
          title: `Meeting notes ready: "${meeting.title}"`,
          body: `${minutes.decisions.length} decision(s) and ${minutes.actionItems.length} action item(s) extracted for review.`,
        })),
      );
    }

    await admin.from("meeting_audit_logs").insert({
      meeting_id: id,
      actor_id: auth.context.userId,
      action: "meeting_processed",
      details: `Processed via ${minutes.modelUsed}: ${minutes.decisions.length} decision(s), ${minutes.actionItems.length} action item(s)`,
    });

    return NextResponse.json({ ok: true, status: "ready", minutes });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Processing failed";
    await admin
      .from("meetings")
      .update({ status: "failed", updated_at: new Date().toISOString() })
      .eq("id", id);
    if (job) {
      await admin
        .from("meeting_processing_jobs")
        .update({
          status: "failed",
          error_message: message,
          completed_at: new Date().toISOString(),
        })
        .eq("id", job.id);
    }
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
