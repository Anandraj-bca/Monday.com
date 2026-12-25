import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/supabase/config";
import { acceptInviteSchema } from "@/lib/validations/schemas";
import {
  canAssignActiveAdminSlot,
  getMaxActiveAdmins,
} from "@/lib/services/rbac-server";

export async function GET(request: Request) {
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Service unavailable" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token")?.trim();
  if (!token) {
    return NextResponse.json(
      { error: "Invitation token is required." },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: invite, error } = await admin
    .from("team_invitations")
    .select("*")
    .eq("token", token)
    .maybeSingle();

  if (error || !invite) {
    return NextResponse.json(
      { error: "Invalid invitation token.", code: "INVITATION_INVALID" },
      { status: 404 },
    );
  }

  if (invite.status === "revoked" || invite.revoked_at) {
    return NextResponse.json(
      { error: "This invitation has been revoked.", code: "INVITATION_REVOKED" },
      { status: 410 },
    );
  }

  if (invite.status === "accepted") {
    const { data: usersPage } = await admin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    const matchedAuth = usersPage?.users.find(
      (u) => u.email?.toLowerCase() === invite.email.toLowerCase(),
    );
    if (matchedAuth?.email_confirmed_at) {
      return NextResponse.json(
        { error: "This invitation has already been accepted. Please sign in.", code: "INVITATION_ACCEPTED" },
        { status: 409 },
      );
    }
  }

  if (
    invite.status === "expired" ||
    (invite.expires_at && new Date(invite.expires_at).getTime() <= Date.now())
  ) {
    await admin
      .from("team_invitations")
      .update({ status: "expired" })
      .eq("id", invite.id);
    return NextResponse.json(
      { error: "This invitation has expired. Ask an admin to resend it.", code: "INVITATION_EXPIRED" },
      { status: 410 },
    );
  }

  return NextResponse.json({
    valid: true,
    invitation: {
      email: invite.email,
      fullName: invite.full_name,
      department: invite.department,
      designation: invite.designation,
      role: invite.role,
      expiresAt: invite.expires_at,
    },
  });
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) {
    return NextResponse.json(
      { error: "Authentication service is not configured." },
      { status: 503 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = acceptInviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid invitation details." },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: invite, error: invError } = await admin
    .from("team_invitations")
    .select("*")
    .eq("token", parsed.data.token)
    .maybeSingle();

  if (invError || !invite) {
    return NextResponse.json(
      { error: "Invalid invitation token.", code: "INVITATION_INVALID" },
      { status: 404 },
    );
  }

  if (invite.email.toLowerCase() !== parsed.data.email.toLowerCase()) {
    return NextResponse.json(
      { error: "Email does not match the invited address." },
      { status: 403 },
    );
  }

  if (invite.status === "revoked" || invite.revoked_at) {
    return NextResponse.json(
      { error: "This invitation has been revoked.", code: "INVITATION_REVOKED" },
      { status: 410 },
    );
  }

  if (invite.status === "accepted") {
    const { data: usersPage } = await admin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    const matchedAuth = usersPage?.users.find(
      (u) => u.email?.toLowerCase() === invite.email.toLowerCase(),
    );
    if (matchedAuth?.email_confirmed_at) {
      return NextResponse.json(
        { error: "Invitation already accepted. Please sign in.", code: "INVITATION_ACCEPTED" },
        { status: 409 },
      );
    }
  }

  if (
    invite.status === "expired" ||
    (invite.expires_at && new Date(invite.expires_at).getTime() <= Date.now())
  ) {
    await admin
      .from("team_invitations")
      .update({ status: "expired" })
      .eq("id", invite.id);
    return NextResponse.json(
      { error: "This invitation has expired.", code: "INVITATION_EXPIRED" },
      { status: 410 },
    );
  }

  const approvedRole = invite.role === "admin" ? "admin" : "employee";

  // Enforce 5-admin active slot limit server-side before activating admin account
  if (approvedRole === "admin") {
    const [{ data: allProfiles }, maxAdmins] = await Promise.all([
      admin.from("profiles").select("id, role, account_status, is_active"),
      getMaxActiveAdmins(),
    ]);
    const slotCheck = canAssignActiveAdminSlot({
      profiles: allProfiles ?? [],
      maxActiveAdmins: maxAdmins,
    });
    if (!slotCheck.allowed) {
      return NextResponse.json(
        {
          error: `Maximum of ${slotCheck.maxActiveAdmins} active administrators reached.`,
          code: "ADMIN_LIMIT_REACHED",
        },
        { status: 409 },
      );
    }
  }

  // Locate or create Auth user cleanly with password & verified email
  const { data: existingUsers } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  const existingAuthUser = existingUsers?.users.find(
    (u) => u.email?.toLowerCase() === parsed.data.email.toLowerCase(),
  );

  let userId: string;
  if (existingAuthUser) {
    const { data: updatedUser, error: updErr } =
      await admin.auth.admin.updateUserById(existingAuthUser.id, {
        password: parsed.data.password,
        email_confirm: true,
        user_metadata: {
          full_name: parsed.data.fullName ?? invite.full_name,
        },
      });
    if (updErr || !updatedUser.user) {
      return NextResponse.json(
        { error: updErr?.message ?? "Failed to activate invited user." },
        { status: 400 },
      );
    }
    userId = updatedUser.user.id;
  } else {
    const { data: createdUser, error: createErr } =
      await admin.auth.admin.createUser({
        email: parsed.data.email,
        password: parsed.data.password,
        email_confirm: true,
        user_metadata: {
          full_name: parsed.data.fullName ?? invite.full_name,
        },
      });
    if (createErr || !createdUser.user) {
      return NextResponse.json(
        { error: createErr?.message ?? "Failed to register invited user." },
        { status: 400 },
      );
    }
    userId = createdUser.user.id;
  }

  const fullName = parsed.data.fullName ?? invite.full_name;
  const { error: profileErr } = await admin.from("profiles").upsert({
    id: userId,
    full_name: fullName,
    email: parsed.data.email,
    department: invite.department,
    designation: invite.designation,
    role: approvedRole,
    account_status: "active",
    is_active: true,
    joined_at: new Date().toISOString(),
  });

  if (profileErr) {
    return NextResponse.json(
      { error: profileErr.message },
      { status: profileErr.message.includes("ADMIN_LIMIT_REACHED") ? 409 : 500 },
    );
  }

  await admin
    .from("team_invitations")
    .update({ status: "accepted", accepted_at: new Date().toISOString() })
    .eq("id", invite.id);

  // Establish session cookie immediately after valid token acceptance
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  // Record onboarding audit entry
  const { data: anyBoard } = await admin
    .from("boards")
    .select("id")
    .limit(1)
    .maybeSingle();
  if (anyBoard) {
    await admin.from("task_activity").insert({
      board_id: anyBoard.id,
      actor_id: userId,
      action: "invitation_accepted",
      entity_type: "profile",
      summary: `${fullName} accepted workspace invitation as ${approvedRole}`,
    });
  }

  return NextResponse.json({
    ok: true,
    role: approvedRole,
    redirectTo: approvedRole === "admin" ? "/admin" : "/my-work",
  });
}
