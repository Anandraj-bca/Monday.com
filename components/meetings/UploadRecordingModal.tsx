"use client";

import React, { useState } from "react";
import { AlertCircle, Upload } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/useToast";
import type { MeetingPlatform, MeetingVisibility } from "@/types/meetings";

export function UploadRecordingModal({
  open,
  onClose,
  boardId,
  onCompleted,
}: {
  open: boolean;
  onClose: () => void;
  boardId?: string | null;
  onCompleted: (meetingId: string) => void;
}) {
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState<MeetingPlatform>("upload");
  const [visibility, setVisibility] = useState<MeetingVisibility>("participants");
  const [participantsText, setParticipantsText] = useState("");
  const [transcriptText, setTranscriptText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [consentChecked, setConsentChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!title.trim()) {
      setErrorMsg("Meeting title is required.");
      return;
    }
    if (!consentChecked) {
      setErrorMsg("Confirm participant consent before uploading or processing.");
      return;
    }
    if (!file && !transcriptText.trim()) {
      setErrorMsg("Upload an audio/video file or paste a meeting transcript.");
      return;
    }

    setSubmitting(true);
    try {
      const participants = participantsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((name) => ({ displayName: name, consentGiven: true }));

      const createRes = await fetch("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          platform,
          boardId: boardId ?? null,
          visibility,
          consentConfirmed: true,
          consentNote: "Confirmed on recording/transcript upload.",
          participants,
          transcriptText: transcriptText.trim(),
        }),
      });
      const createData = (await createRes.json()) as {
        meeting?: { id: string };
        error?: string;
      };
      if (!createRes.ok || !createData.meeting) {
        throw new Error(createData.error ?? "Failed to create meeting.");
      }

      const meetingId = createData.meeting.id;

      if (file) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("consentConfirmed", "true");
        const upRes = await fetch(`/api/meetings/${meetingId}/upload`, {
          method: "POST",
          body: fd,
        });
        const upData = (await upRes.json()) as { error?: string };
        if (!upRes.ok) {
          throw new Error(upData.error ?? "Media upload failed.");
        }
      }

      // Queue & kick off AI processing
      void fetch(`/api/meetings/${meetingId}/process`, { method: "POST" });

      toast({
        title: "Meeting queued for AI analysis",
        description: "Transcription, decisions, and action items are processing.",
        variant: "success",
      });
      setTitle("");
      setTranscriptText("");
      setParticipantsText("");
      setFile(null);
      setConsentChecked(false);
      onClose();
      onCompleted(meetingId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Upload Audio / Video or Transcript"
      description="Media is stored privately in Supabase Storage. Only authorized users receive short-lived signed URLs."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-[#323338] mb-1">
            Meeting Title
          </label>
          <Input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. VIMORA Q1 Sponsorship Review"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Source Platform
            </label>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value as MeetingPlatform)}
              className="h-8 w-full rounded-[4px] border border-[#c3c6d4] bg-white px-2 text-xs"
            >
              <option value="upload">Audio / Video Upload</option>
              <option value="google_meet">Google Meet</option>
              <option value="zoom">Zoom</option>
              <option value="microsoft_teams">Microsoft Teams</option>
              <option value="in_person">In-Person</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Access Visibility
            </label>
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as MeetingVisibility)}
              className="h-8 w-full rounded-[4px] border border-[#c3c6d4] bg-white px-2 text-xs"
            >
              <option value="participants">Participants & Admins</option>
              <option value="admins">Admins & Super Admin Only</option>
              <option value="organization">Entire Organization</option>
              <option value="private">Private (Only Me & Super Admin)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#323338] mb-1">
            Participants (comma-separated)
          </label>
          <Input
            value={participantsText}
            onChange={(e) => setParticipantsText(e.target.value)}
            placeholder="Anand, Meera, Karthik"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#323338] mb-1">
            Audio / Video File (optional if pasting transcript, max 50 MB)
          </label>
          <input
            type="file"
            accept="audio/*,video/*"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-xs text-[#676879]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#323338] mb-1">
            Or Paste Transcript (Speaker: Statement format)
          </label>
          <textarea
            rows={4}
            value={transcriptText}
            onChange={(e) => setTranscriptText(e.target.value)}
            placeholder={"Anand: Let's finalize the sponsorship report by Friday.\nMeera: Agreed, I will share the creative deck tomorrow."}
            className="w-full rounded-[4px] border border-[#c3c6d4] p-2 text-xs focus:border-[#0073ea] focus:outline-none"
          />
        </div>

        <label className="flex items-start gap-2 rounded-lg border border-[#d0d4e4] bg-[#f8f9fc] p-2.5 text-[11.5px] text-[#323338] cursor-pointer">
          <input
            type="checkbox"
            checked={consentChecked}
            onChange={(e) => setConsentChecked(e.target.checked)}
            className="mt-0.5"
          />
          <span>
            I confirm participant consent has been obtained for storing and analyzing this meeting.
          </span>
        </label>

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            <Upload className="h-3.5 w-3.5" />
            {submitting ? "Uploading..." : "Create & Analyze"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
