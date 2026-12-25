"use client";

import React, { useEffect, useRef, useState } from "react";
import { Mic, Pause, Play, Square, Upload, AlertCircle } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/useToast";

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function InPersonRecorderModal({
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
  const [consentChecked, setConsentChecked] = useState(false);
  const [visibility, setVisibility] = useState<"participants" | "admins" | "organization">("participants");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [recordingState, setRecordingState] = useState<"idle" | "recording" | "paused" | "stopped">("idle");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!open) return;
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices
      .enumerateDevices()
      .then((list) => {
        const inputs = list.filter((d) => d.kind === "audioinput");
        setDevices(inputs);
        if (inputs[0]?.deviceId) setSelectedDeviceId(inputs[0].deviceId);
      })
      .catch(() => {
        // Device enumeration unavailable before permission prompt
      });
  }, [open]);

  useEffect(() => {
    if (recordingState !== "recording") return;
    const id = setInterval(() => setElapsedSec((prev) => prev + 1), 1000);
    return () => clearInterval(id);
  }, [recordingState]);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const resetAll = () => {
    stopStream();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setRecordingState("idle");
    setElapsedSec(0);
    setAudioBlob(null);
    setPreviewUrl(null);
    setErrorMsg(null);
    setTitle("");
    setConsentChecked(false);
    chunksRef.current = [];
  };

  const handleClose = () => {
    resetAll();
    onClose();
  };

  const handleStart = async () => {
    setErrorMsg(null);
    if (!consentChecked) {
      setErrorMsg("You must confirm participant recording consent before starting.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: selectedDeviceId ? { deviceId: { exact: selectedDeviceId } } : true,
      });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        setAudioBlob(blob);
        setPreviewUrl(URL.createObjectURL(blob));
        stopStream();
      };

      recorder.start(1000);
      setElapsedSec(0);
      setRecordingState("recording");
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Microphone access failed: ${err.message}`
          : "Unable to access microphone.",
      );
    }
  };

  const handlePause = () => {
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.pause();
      setRecordingState("paused");
    }
  };

  const handleResume = () => {
    if (recorderRef.current?.state === "paused") {
      recorderRef.current.resume();
      setRecordingState("recording");
    }
  };

  const handleStop = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
      setRecordingState("stopped");
    }
  };

  const handleUploadAndProcess = async () => {
    if (!audioBlob || !consentChecked) return;
    if (!title.trim()) {
      setErrorMsg("Enter a meeting title before uploading.");
      return;
    }
    setUploading(true);
    setErrorMsg(null);
    try {
      const createRes = await fetch("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          platform: "in_person",
          boardId: boardId ?? null,
          durationSeconds: elapsedSec,
          consentConfirmed: true,
          consentNote: "Confirmed via In-Person Browser Recorder consent prompt.",
          visibility,
        }),
      });
      const createData = (await createRes.json()) as {
        meeting?: { id: string };
        error?: string;
      };
      if (!createRes.ok || !createData.meeting) {
        throw new Error(createData.error ?? "Failed to create meeting record.");
      }

      const meetingId = createData.meeting.id;
      const fd = new FormData();
      fd.append("file", new File([audioBlob], `in-person-${Date.now()}.webm`, { type: "audio/webm" }));
      fd.append("consentConfirmed", "true");

      const uploadRes = await fetch(`/api/meetings/${meetingId}/upload`, {
        method: "POST",
        body: fd,
      });
      const uploadData = (await uploadRes.json()) as { error?: string };
      if (!uploadRes.ok) {
        throw new Error(uploadData.error ?? "Recording upload failed.");
      }

      toast({
        title: "Recording uploaded privately",
        description: "Starting transcription and AI minutes generation...",
        variant: "success",
      });

      // Trigger background processing call asynchronously
      void fetch(`/api/meetings/${meetingId}/process`, { method: "POST" });

      resetAll();
      onClose();
      onCompleted(meetingId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="In-Person Meeting Recorder"
      description="Visible recording indicator & participant consent are enforced for every capture."
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Meeting Title
            </label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Weekly Operations Sync"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Access Visibility
            </label>
            <select
              value={visibility}
              onChange={(e) =>
                setVisibility(e.target.value as "participants" | "admins" | "organization")
              }
              className="h-8 w-full rounded-[4px] border border-[#c3c6d4] bg-white px-2 text-xs"
            >
              <option value="participants">Participants & Admins</option>
              <option value="admins">Admins & Super Admin Only</option>
              <option value="organization">Entire Organization</option>
            </select>
          </div>
        </div>

        {devices.length > 0 && (
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Microphone Device
            </label>
            <select
              value={selectedDeviceId}
              disabled={recordingState === "recording" || recordingState === "paused"}
              onChange={(e) => setSelectedDeviceId(e.target.value)}
              className="h-8 w-full rounded-[4px] border border-[#c3c6d4] bg-white px-2 text-xs disabled:bg-[#f5f6f8]"
            >
              {devices.map((d, i) => (
                <option key={d.deviceId || i} value={d.deviceId}>
                  {d.label || `Microphone ${i + 1}`}
                </option>
              ))}
            </select>
          </div>
        )}

        <label className="flex items-start gap-2.5 rounded-lg border border-[#d0d4e4] bg-[#f8f9fc] p-3 text-xs text-[#323338] cursor-pointer">
          <input
            type="checkbox"
            checked={consentChecked}
            onChange={(e) => setConsentChecked(e.target.checked)}
            className="mt-0.5"
          />
          <span>
            I confirm that <strong>all meeting participants have been informed</strong> and have consented to this recording and AI transcription.
          </span>
        </label>

        {/* Live Recording Status Box */}
        <div className="rounded-xl border border-[#e6e9ef] bg-[#fafbfc] p-5 flex flex-col items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold">
            {recordingState === "recording" ? (
              <span className="inline-flex items-center gap-1.5 text-red-600">
                <span className="h-2.5 w-2.5 rounded-full bg-red-600 animate-pulse" />
                RECORDING LIVE
              </span>
            ) : recordingState === "paused" ? (
              <span className="text-amber-700">RECORDING PAUSED</span>
            ) : recordingState === "stopped" ? (
              <span className="text-emerald-700">READY TO UPLOAD</span>
            ) : (
              <span className="text-[#676879]">Ready to record</span>
            )}
          </div>

          <div className="font-mono text-3xl font-bold text-[#091f3e]">
            {formatTimer(elapsedSec)}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            {recordingState === "idle" && (
              <Button variant="primary" onClick={() => void handleStart()}>
                <Mic className="h-4 w-4" />
                Start Recording
              </Button>
            )}
            {recordingState === "recording" && (
              <>
                <Button variant="outline" onClick={handlePause}>
                  <Pause className="h-4 w-4" />
                  Pause
                </Button>
                <Button variant="danger" onClick={handleStop}>
                  <Square className="h-4 w-4" />
                  Stop
                </Button>
              </>
            )}
            {recordingState === "paused" && (
              <>
                <Button variant="primary" onClick={handleResume}>
                  <Play className="h-4 w-4" />
                  Resume
                </Button>
                <Button variant="danger" onClick={handleStop}>
                  <Square className="h-4 w-4" />
                  Stop
                </Button>
              </>
            )}
            {recordingState === "stopped" && (
              <Button variant="outline" onClick={resetAll}>
                Discard & Restart
              </Button>
            )}
          </div>

          {previewUrl && (
            <audio controls src={previewUrl} className="w-full mt-2" />
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!audioBlob || uploading}
            onClick={() => void handleUploadAndProcess()}
          >
            <Upload className="h-3.5 w-3.5" />
            {uploading ? "Uploading..." : "Upload & Generate Notes"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
