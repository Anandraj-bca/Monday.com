import type { MeetingIntegrationStatus } from "@/types/meetings";

export interface MeetingProviderAdapter {
  provider: "google_meet" | "zoom" | "microsoft_teams";
  label: string;
  requiredEnvVars: string[];
  capabilities: string[];
  limitations: string[];
  isConfigured: () => boolean;
  getMissingEnvVars: () => string[];
}

function hasEnv(name: string): boolean {
  return Boolean(process.env[name]?.trim());
}

export const MEETING_PROVIDER_ADAPTERS: MeetingProviderAdapter[] = [
  {
    provider: "google_meet",
    label: "Google Meet",
    requiredEnvVars: ["GOOGLE_MEET_CLIENT_ID", "GOOGLE_MEET_CLIENT_SECRET"],
    capabilities: [
      "Google OAuth 2.0 connection",
      "Authorized Calendar & Meet conference discovery",
      "Cloud recording ingestion via Google Drive API (Workspace plans)",
    ],
    limitations: [
      "Native Meet recording requires eligible Google Workspace edition.",
      "Live third-party bot recording requires explicit host/participant consent and approved bot service.",
    ],
    isConfigured: () =>
      hasEnv("GOOGLE_MEET_CLIENT_ID") && hasEnv("GOOGLE_MEET_CLIENT_SECRET"),
    getMissingEnvVars: () =>
      ["GOOGLE_MEET_CLIENT_ID", "GOOGLE_MEET_CLIENT_SECRET"].filter((k) => !hasEnv(k)),
  },
  {
    provider: "zoom",
    label: "Zoom",
    requiredEnvVars: ["ZOOM_CLIENT_ID", "ZOOM_CLIENT_SECRET"],
    capabilities: [
      "Zoom OAuth 2.0 app integration",
      "Scheduled & past meeting discovery",
      "Cloud recording & VTT transcript ingestion (Zoom Cloud Recording plans)",
    ],
    limitations: [
      "Cloud recording webhooks require a paid Zoom plan and Marketplace app approval.",
      "Participant recording consent prompt is enforced before recording begins.",
    ],
    isConfigured: () => hasEnv("ZOOM_CLIENT_ID") && hasEnv("ZOOM_CLIENT_SECRET"),
    getMissingEnvVars: () =>
      ["ZOOM_CLIENT_ID", "ZOOM_CLIENT_SECRET"].filter((k) => !hasEnv(k)),
  },
  {
    provider: "microsoft_teams",
    label: "Microsoft Teams",
    requiredEnvVars: [
      "MICROSOFT_TEAMS_CLIENT_ID",
      "MICROSOFT_TEAMS_CLIENT_SECRET",
      "MICROSOFT_TEAMS_TENANT_ID",
    ],
    capabilities: [
      "Microsoft Entra OAuth 2.0 connection",
      "Microsoft Graph onlineMeetings discovery",
      "Authorized call recording & transcript fetch where Graph permissions are granted",
    ],
    limitations: [
      "Transcript and recording APIs require tenant admin consent for OnlineMeetingTranscript.Read.All / CallRecordings.",
      "Availability depends on Microsoft 365 license and Teams meeting policy.",
    ],
    isConfigured: () =>
      hasEnv("MICROSOFT_TEAMS_CLIENT_ID") &&
      hasEnv("MICROSOFT_TEAMS_CLIENT_SECRET") &&
      hasEnv("MICROSOFT_TEAMS_TENANT_ID"),
    getMissingEnvVars: () =>
      [
        "MICROSOFT_TEAMS_CLIENT_ID",
        "MICROSOFT_TEAMS_CLIENT_SECRET",
        "MICROSOFT_TEAMS_TENANT_ID",
      ].filter((k) => !hasEnv(k)),
  },
];

export function buildMeetingIntegrationStatuses(
  dbRows: Array<{
    provider: string;
    status: string;
    account_email?: string | null;
    last_synced_at?: string | null;
  }> = [],
): MeetingIntegrationStatus[] {
  const rowMap = new Map(dbRows.map((r) => [r.provider, r]));

  return MEETING_PROVIDER_ADAPTERS.map((adapter) => {
    const row = rowMap.get(adapter.provider);
    const configured = adapter.isConfigured();
    const status: MeetingIntegrationStatus["status"] = configured
      ? ((row?.status as MeetingIntegrationStatus["status"]) ?? "disabled")
      : "not_configured";

    return {
      provider: adapter.provider,
      label: adapter.label,
      configured,
      status,
      requiredEnvVars: adapter.requiredEnvVars,
      missingEnvVars: adapter.getMissingEnvVars(),
      capabilities: adapter.capabilities,
      limitations: adapter.limitations,
      accountEmail: row?.account_email ?? "",
      lastSyncedAt: row?.last_synced_at ?? null,
    };
  });
}
