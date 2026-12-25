import { describe, expect, it } from "vitest";
import { canUserAccessMeeting } from "@/lib/services/meeting-access";
import { parsePlainTranscriptIntoSegments } from "@/lib/services/meeting-ai-service";
import { buildMeetingIntegrationStatuses } from "@/lib/services/meeting-integrations";
import {
  createMeetingSchema,
  meetingSearchSchema,
  reviewActionItemSchema,
} from "@/lib/validations/meetings";

describe("Vimi Meeting Intelligence permissions, parsing & adapters", () => {
  it("requires explicit participant consent before creating or recording a meeting", () => {
    expect(
      createMeetingSchema.safeParse({
        title: "Q1 Planning",
        platform: "in_person",
        consentConfirmed: false,
      }).success,
    ).toBe(false);

    expect(
      createMeetingSchema.safeParse({
        title: "Q1 Planning",
        platform: "in_person",
        consentConfirmed: true,
      }).success,
    ).toBe(true);
  });

  it("parses timestamped and speaker-labeled transcripts accurately", () => {
    const segments = parsePlainTranscriptIntoSegments(
      "[00:15] Anand: Finalize the sponsorship report by Friday.\nMeera: I will share the design deck tomorrow.",
    );
    expect(segments).toHaveLength(2);
    expect(segments[0].speakerLabel).toBe("Anand");
    expect(segments[0].startMs).toBe(15000);
    expect(segments[1].speakerLabel).toBe("Meera");
  });

  it("enforces role-based and visibility-based meeting access permissions", () => {
    const privateMeeting = { id: "m1", created_by: "owner-1", visibility: "private" };
    const orgMeeting = { id: "m2", created_by: "owner-1", visibility: "organization" };
    const partMeeting = { id: "m3", created_by: "owner-1", visibility: "participants" };

    // Super Admin can access any meeting
    expect(
      canUserAccessMeeting({ role: "super_admin", userId: "sa-1", meeting: privateMeeting }),
    ).toBe(true);

    // Admin cannot access another user's private meeting without participation
    expect(
      canUserAccessMeeting({ role: "admin", userId: "adm-1", meeting: privateMeeting }),
    ).toBe(false);

    // Employee can access organization meetings or meetings they participate in
    expect(
      canUserAccessMeeting({ role: "employee", userId: "emp-1", meeting: orgMeeting }),
    ).toBe(true);
    expect(
      canUserAccessMeeting({ role: "employee", userId: "emp-1", meeting: partMeeting }),
    ).toBe(false);
    expect(
      canUserAccessMeeting({
        role: "employee",
        userId: "emp-1",
        meeting: partMeeting,
        participantProfileIds: ["emp-1"],
      }),
    ).toBe(true);
  });

  it("reports honest not_configured status for OAuth providers lacking env vars", () => {
    const prevGoogle = process.env.GOOGLE_MEET_CLIENT_ID;
    const prevZoom = process.env.ZOOM_CLIENT_ID;
    const prevTeams = process.env.MICROSOFT_TEAMS_CLIENT_ID;
    delete process.env.GOOGLE_MEET_CLIENT_ID;
    delete process.env.ZOOM_CLIENT_ID;
    delete process.env.MICROSOFT_TEAMS_CLIENT_ID;
    try {
      const statuses = buildMeetingIntegrationStatuses([]);
      expect(statuses).toHaveLength(3);
      for (const s of statuses) {
        expect(s.configured).toBe(false);
        expect(s.status).toBe("not_configured");
        expect(s.missingEnvVars.length).toBeGreaterThan(0);
      }
    } finally {
      if (prevGoogle) process.env.GOOGLE_MEET_CLIENT_ID = prevGoogle;
      if (prevZoom) process.env.ZOOM_CLIENT_ID = prevZoom;
      if (prevTeams) process.env.MICROSOFT_TEAMS_CLIENT_ID = prevTeams;
    }
  });

  it("validates action-item approval and search payloads", () => {
    expect(reviewActionItemSchema.safeParse({ action: "approve" }).success).toBe(true);
    expect(reviewActionItemSchema.safeParse({ action: "delete" }).success).toBe(false);
    expect(meetingSearchSchema.safeParse({ query: "a" }).success).toBe(false);
    expect(
      meetingSearchSchema.safeParse({ query: "Who owns the sponsorship report?" }).success,
    ).toBe(true);
  });
});
