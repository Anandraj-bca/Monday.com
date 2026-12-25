import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAuthenticatedProfile } from "@/lib/services/rbac-server";
import { canUserAccessMeeting } from "@/lib/services/meeting-access";

export async function GET(request: Request) {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const path = searchParams.get("path");
  const meetingId = searchParams.get("meetingId");

  if (!path || path.includes("..") || !meetingId) {
    return NextResponse.json({ error: "Invalid recording request" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const [{ data: meeting }, { data: parts }] = await Promise.all([
    admin.from("meetings").select("*").eq("id", meetingId).maybeSingle(),
    admin.from("meeting_participants").select("profile_id").eq("meeting_id", meetingId),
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

  const { data, error } = await admin.storage
    .from("meeting-recordings")
    .createSignedUrl(path, 60);

  if (error || !data) {
    return NextResponse.json({ error: "Recording not found" }, { status: 404 });
  }

  return NextResponse.redirect(data.signedUrl);
}
