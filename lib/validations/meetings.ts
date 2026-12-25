import { z } from "zod";

export const meetingPlatformSchema = z.enum([
  "google_meet",
  "zoom",
  "microsoft_teams",
  "in_person",
  "upload",
]);

export const meetingVisibilitySchema = z.enum([
  "private",
  "participants",
  "admins",
  "organization",
]);

export const createMeetingSchema = z.object({
  title: z.string().trim().min(2, "Meeting title is required").max(180),
  description: z.string().trim().max(2000).optional().default(""),
  boardId: z.string().nullable().optional().default(null),
  platform: meetingPlatformSchema.default("upload"),
  durationSeconds: z.number().int().min(0).max(86400).optional().default(0),
  consentConfirmed: z.boolean().refine((v) => v === true, {
    message: "Participant consent must be confirmed before recording or processing a meeting.",
  }),
  consentNote: z.string().trim().max(400).optional().default(""),
  visibility: meetingVisibilitySchema.optional().default("participants"),
  retentionDays: z.number().int().min(7).max(3650).optional().default(365),
  participants: z
    .array(
      z.object({
        displayName: z.string().trim().min(1).max(100),
        email: z.string().trim().max(200).optional().default(""),
        profileId: z.string().nullable().optional().default(null),
        consentGiven: z.boolean().optional().default(true),
      }),
    )
    .optional()
    .default([]),
  transcriptText: z.string().max(150000).optional().default(""),
});

export const updateTranscriptSegmentSchema = z.object({
  segmentId: z.string().min(1),
  text: z.string().trim().min(1).max(5000).optional(),
  speakerLabel: z.string().trim().min(1).max(80).optional(),
  speakerProfileId: z.string().nullable().optional(),
  speakerVerified: z.boolean().optional(),
});

export const reviewActionItemSchema = z.object({
  action: z.enum(["approve", "reject"]),
  boardId: z.string().min(1).optional(),
  groupId: z.string().min(1).optional(),
  ownerId: z.string().nullable().optional(),
  title: z.string().trim().min(1).max(180).optional(),
  description: z.string().max(4000).optional(),
  priority: z.enum(["low", "medium", "high", "critical"]).optional(),
  dueDate: z.string().nullable().optional(),
});

export const meetingSearchSchema = z.object({
  query: z.string().trim().min(2, "Enter a search question").max(800),
});

export const updateIntegrationSchema = z.object({
  provider: z.enum(["google_meet", "zoom", "microsoft_teams"]),
  status: z.enum(["not_configured", "connected", "error", "disabled"]),
  accountEmail: z.string().trim().max(200).optional().default(""),
});
