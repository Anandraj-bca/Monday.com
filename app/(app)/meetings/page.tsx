"use client";

import React, { useState } from "react";
import { ArrowRight, Mic, Plus } from "lucide-react";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { formatShortDate } from "@/lib/utils/dates";

export default function MeetingsPage() {
  const { state, createMeeting, createTask } = useWorkspaceStore();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [duration, setDuration] = useState(30);
  const [participants, setParticipants] = useState("Anand Baskaran, Meera Nair");
  const [summary, setSummary] = useState("");
  const [actionItemsText, setActionItemsText] = useState("");

  if (!state) return null;

  const primaryBoard = state.boards[0];
  const primaryGroup = state.groups.find((g) => g.boardId === primaryBoard?.id);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !summary.trim()) return;
    await createMeeting({
      title: title.trim(),
      boardId: primaryBoard?.id ?? null,
      durationMinutes: duration,
      participants: participants
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      summary: summary.trim(),
      actionItems: actionItemsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setTitle("");
    setSummary("");
    setActionItemsText("");
    setOpen(false);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-white p-5 sm:p-7 pb-20 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e6e9ef] pb-4">
        <div className="flex items-center gap-2.5">
          <Mic className="h-5 w-5 text-[#0073ea]" />
          <div>
            <h1 className="text-[20px] font-semibold text-[#323338]">
              Meeting Recordings & Notetaker
            </h1>
            <p className="text-xs text-[#676879]">
              Capture internal meeting summaries and convert action items into board tasks.
            </p>
          </div>
        </div>
        <Button variant="primary" onClick={() => setOpen(true)}>
          <Plus className="h-3.5 w-3.5" />
          Add Meeting Note
        </Button>
      </div>

      <div className="space-y-4">
        {state.meetings.map((meeting) => (
          <div
            key={meeting.id}
            className="rounded-[8px] border border-[#d0d4e4] bg-white p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#323338]">
                  {meeting.title}
                </h2>
                <div className="text-xs text-[#676879]">
                  {formatShortDate(meeting.recordedAt)} · {meeting.durationMinutes}{" "}
                  min · {meeting.participants.join(", ")}
                </div>
              </div>
            </div>

            <p className="text-xs text-[#323338] leading-relaxed bg-[#fafbfc] rounded p-3 border border-[#e6e9ef]">
              {meeting.summary}
            </p>

            {meeting.actionItems.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#676879]">
                  Action Items
                </div>
                {meeting.actionItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 rounded border border-[#e6e9ef] px-3 py-2 text-xs"
                  >
                    <span className="text-[#323338]">{item}</span>
                    {primaryBoard && primaryGroup && (
                      <button
                        type="button"
                        onClick={() =>
                          void createTask({
                            boardId: primaryBoard.id,
                            groupId: primaryGroup.id,
                            title: item,
                          })
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0073ea] hover:underline shrink-0 cursor-pointer"
                      >
                        Send to {primaryBoard.name}
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add Meeting Note"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Meeting Title
            </label>
            <Input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Weekly Design & Production Sync"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#323338] mb-1">
                Duration (minutes)
              </label>
              <Input
                type="number"
                min={5}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value) || 30)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#323338] mb-1">
                Participants
              </label>
              <Input
                value={participants}
                onChange={(e) => setParticipants(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Summary
            </label>
            <textarea
              required
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="w-full rounded border border-[#c3c6d4] p-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Action Items (one per line)
            </label>
            <textarea
              rows={3}
              value={actionItemsText}
              onChange={(e) => setActionItemsText(e.target.value)}
              className="w-full rounded border border-[#c3c6d4] p-2 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save Note
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
