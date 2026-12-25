import { isAdminOrSuperAdminRole, isSuperAdminRole } from "@/lib/services/rbac-server";

export function canUserAccessMeeting(params: {
  role: string;
  userId: string;
  meeting: {
    id: string;
    created_by?: string | null;
    visibility?: string | null;
  };
  participantProfileIds?: string[];
  permittedProfileIds?: string[];
}): boolean {
  if (isSuperAdminRole(params.role)) return true;
  if (params.meeting.created_by === params.userId) return true;
  if (params.meeting.visibility === "organization") return true;
  if (isAdminOrSuperAdminRole(params.role) && params.meeting.visibility !== "private") {
    return true;
  }
  if (params.participantProfileIds?.includes(params.userId)) return true;
  if (params.permittedProfileIds?.includes(params.userId)) return true;
  return false;
}
