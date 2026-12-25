export type MeetingPlatform =
  | "google_meet"
  | "zoom"
  | "microsoft_teams"
  | "in_person"
  | "upload";

export type MeetingStatus =
  | "scheduled"
  | "recording"
  | "uploaded"
  | "processing"
  | "ready"
  | "failed"
  | "archived";

export type MeetingVisibility =
  | "private"
  | "participants"
  | "admins"
  | "organization";

export type ConfidenceLabel = "confirmed" | "ai_suggested";
export type ActionItemApprovalStatus = "pending" | "approved" | "rejected";
export type ProcessingJobStatus = "queued" | "processing" | "completed" | "failed";

export interface MeetingRecord {
  id: string;
  workspaceId: string;
  boardId: string | null;
  title: string;
  description: string;
  platform: MeetingPlatform;
  status: MeetingStatus;
  scheduledAt: string | null;
  startedAt: string | null;
  endedAt: string | null;
  durationSeconds: number;
  consentConfirmed: boolean;
  consentNote: string;
  visibility: MeetingVisibility;
  retentionDays: number;
  externalMeetingId: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MeetingParticipant {
  id: string;
  meetingId: string;
  profileId: string | null;
  displayName: string;
  email: string;
  speakerLabel: string | null;
  roleInMeeting: "host" | "participant" | "guest";
  consentGiven: boolean;
  joinedAt: string;
}

export interface MeetingMediaRecording {
  id: string;
  meetingId: string | null;
  title: string;
  storageBucket: string;
  storagePath: string | null;
  mimeType: string;
  sizeBytes: number;
  isPrivate: boolean;
  uploadedBy: string | null;
  retentionUntil: string | null;
  createdAt: string;
}

export interface TranscriptSegment {
  id: string;
  transcriptId: string;
  meetingId: string;
  segmentIndex: number;
  speakerLabel: string;
  speakerProfileId: string | null;
  speakerVerified: boolean;
  startMs: number;
  endMs: number;
  text: string;
  confidence: number | null;
}

export interface MeetingTranscript {
  id: string;
  meetingId: string;
  language: string;
  status: "pending" | "processing" | "ready" | "failed";
  fullText: string;
  sourceEngine: string;
  editedBy: string | null;
  editedAt: string | null;
  updatedAt: string;
}

export interface MeetingSummary {
  id: string;
  meetingId: string;
  executiveSummary: string;
  discussionTopics: string[];
  keyPoints: string[];
  unresolvedQuestions: string[];
  followUpRecommendations: string[];
  modelUsed: string;
  generatedAt: string;
}

export interface MeetingDecision {
  id: string;
  meetingId: string;
  statement: string;
  sourceSegmentIds: string[];
  confidenceLabel: ConfidenceLabel;
  status: "active" | "unresolved" | "superseded";
  createdAt: string;
}

export interface MeetingActionItem {
  id: string;
  meetingId: string;
  title: string;
  description: string;
  suggestedOwnerId: string | null;
  suggestedOwnerName: string;
  suggestedPriority: "low" | "medium" | "high" | "critical";
  suggestedDueDate: string | null;
  sourceSegmentIds: string[];
  confidenceLabel: ConfidenceLabel;
  approvalStatus: ActionItemApprovalStatus;
  approvedBy: string | null;
  approvedAt: string | null;
  linkedTaskId: string | null;
  boardId: string | null;
  groupId: string | null;
  createdAt: string;
}

export interface MeetingProcessingJob {
  id: string;
  meetingId: string;
  recordingId: string | null;
  jobType: "extract_audio" | "transcribe" | "summarize" | "extract_insights";
  status: ProcessingJobStatus;
  attempts: number;
  maxAttempts: number;
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface MeetingAuditLog {
  id: string;
  meetingId: string | null;
  actorId: string | null;
  action: string;
  details: string;
  createdAt: string;
}

export interface MeetingIntegrationStatus {
  provider: "google_meet" | "zoom" | "microsoft_teams";
  label: string;
  configured: boolean;
  status: "not_configured" | "connected" | "error" | "disabled";
  requiredEnvVars: string[];
  missingEnvVars: string[];
  capabilities: string[];
  limitations: string[];
  accountEmail: string;
  lastSyncedAt: string | null;
}

export interface MeetingDetailPayload {
  meeting: MeetingRecord;
  participants: MeetingParticipant[];
  recordings: MeetingMediaRecording[];
  transcript: MeetingTranscript | null;
  segments: TranscriptSegment[];
  summary: MeetingSummary | null;
  decisions: MeetingDecision[];
  actionItems: MeetingActionItem[];
  jobs: MeetingProcessingJob[];
  auditLogs: MeetingAuditLog[];
}
