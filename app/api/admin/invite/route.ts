import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAppOrigin } from "@/lib/supabase/config";
import {
  canAssignActiveAdminSlot,
  getMaxActiveAdmins,
  isSuperAdminRole,
  logRoleChangeAudit,
  requireAdminProfile,
} from "@/lib/services/rbac-server";
import { inviteMemberSchema } from "@/lib/validations/schemas";

const manageInviteSchema = z.object({
  id: z.string().min(1),
  action: z.enum(["revoke", "resend"]),
});

export async function POST(request: Request) {
  const auth = await requireAdminProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = inviteMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid invitation payload" },
      { status: 400 },
    );
  }

  // Only the Super Admin can invite additional Administrators
  if (parsed.data.role === "admin" && !isSuperAdminRole(auth.context.profile.role)) {
    return NextResponse.json(
      {
        error: "Only the Super Admin can invite additional Administrators.",
        code: "SUPER_ADMIN_REQUIRED",
      },
      { status: 403 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: ws } = await admin
    .from("workspaces")
    .select("id")
    .limit(1)
    .single();
  if (!ws) {
    return NextResponse.json({ error: "Workspace missing" }, { status: 404 });
  }

  // Enforce 5-admin active slot limit (Super Admin does NOT count toward limit)
  if (parsed.data.role === "admin") {
    const [{ data: allProfiles }, maxAdmins] = await Promise.all([
      admin.from("profiles").select("id, role, account_status, is_active"),
      getMaxActiveAdmins(),
    ]);
    const slot = canAssignActiveAdminSlot({
      profiles: allProfiles ?? [],
      maxActiveAdmins: maxAdmins,
    });
    if (!slot.allowed) {
      return NextResponse.json(
        {
          error: `Maximum of ${slot.maxActiveAdmins} active additional administrators reached (${slot.currentActiveAdmins}/${slot.maxActiveAdmins}). Deactivate an existing admin, increase the limit, or invite as Employee.`,
          code: "ADMIN_LIMIT_REACHED",
        },
        { status: 409 },
      );
    }
  }

  const { data: existingProfile } = await admin
    .from("profiles")
    .select("id, account_status")
    .ilike("email", parsed.data.email)
    .maybeSingle();

  if (existingProfile && existingProfile.account_status === "active") {
    return NextResponse.json(
      { error: "An active employee with this email already exists." },
      { status: 409 },
    );
  }

  const token = randomUUID();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const { data: invitation, error: invErr } = await admin
    .from("team_invitations")
    .upsert(
      {
        workspace_id: ws.id,
        email: parsed.data.email,
        full_name: parsed.data.fullName,
        department: parsed.data.department,
        designation: parsed.data.designation,
        role: parsed.data.role,
        status: "pending",
        invited_by: auth.context.userId,
        token,
        expires_at: expiresAt,
        revoked_at: null,
        accepted_at: null,
      },
      { onConflict: "workspace_id,email" },
    )
    .select()
    .single();

  if (invErr || !invitation) {
    return NextResponse.json(
      { error: invErr?.message ?? "Failed to create invitation record." },
      { status: 500 },
    );
  }

  const origin = getAppOrigin(request);
  const acceptPath = `/accept-invite?token=${encodeURIComponent(token)}`;
  const redirectTo = `${origin}${acceptPath}`;

  let emailSent = true;
  let emailWarning: string | undefined;
  let deliveryMethod: "invite" | "recovery" | "none" = "invite";
  const { error: emailErr } = await admin.auth.admin.inviteUserByEmail(
    parsed.data.email,
    {
      redirectTo,
      data: {
        full_name: parsed.data.fullName,
        role: parsed.data.role,
        invitation_token: token,
      },
    },
  );

  if (emailErr) {
    const alreadyExists = /already\s+(been\s+)?registered|already\s+exists/i.test(
      emailErr.message,
    );
    if (alreadyExists) {
      // User already exists in Supabase Auth (e.g. previously invited/confirmed) -> send recovery email via Resend SMTP
      const { error: recoveryErr } = await admin.auth.resetPasswordForEmail(
        parsed.data.email,
        { redirectTo },
      );
      if (recoveryErr) {
        emailSent = false;
        deliveryMethod = "none";
        emailWarning = `Auth user already exists, and fallback email failed: ${recoveryErr.message}`;
      } else {
        emailSent = true;
        deliveryMethod = "recovery";
      }
    } else {
      emailSent = false;
      deliveryMethod = "none";
      emailWarning = emailErr.message;
    }
  } else {
    // Keep invitation pending & profile in 'invited' state until user completes setup on /accept-invite
    await Promise.all([
      admin
        .from("team_invitations")
        .update({ status: "pending", accepted_at: null })
        .eq("id", invitation.id),
      admin
        .from("profiles")
        .update({ account_status: "invited", is_active: false })
        .ilike("email", parsed.data.email)
        .eq("account_status", "active"),
    ]);
  }

  await logRoleChangeAudit({
    actorId: auth.context.userId,
    actorEmail: auth.context.email,
    targetEmail: parsed.data.email,
    action: "employee_invited",
    newRole: parsed.data.role,
    newStatus: "invited",
    details: `${auth.context.profile.fullName} invited ${parsed.data.email} as ${parsed.data.role} (emailSent=${emailSent}, method=${deliveryMethod})`,
  });

  return NextResponse.json({
    ok: true,
    invitation,
    acceptUrl: `${origin}${acceptPath}`,
    emailSent,
    deliveryMethod,
    emailWarning,
  });
}

export async function PATCH(request: Request) {
  const auth = await requireAdminProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = manageInviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid invitation management action" },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: invite } = await admin
    .from("team_invitations")
    .select("*")
    .eq("id", parsed.data.id)
    .maybeSingle();

  if (!invite) {
    return NextResponse.json({ error: "Invitation not found" }, { status: 404 });
  }

  // Only Super Admin can manage Admin invitations
  if (invite.role === "admin" && !isSuperAdminRole(auth.context.profile.role)) {
    return NextResponse.json(
      {
        error: "Only the Super Admin can revoke or resend Administrator invitations.",
        code: "SUPER_ADMIN_REQUIRED",
      },
      { status: 403 },
    );
  }

  if (parsed.data.action === "revoke") {
    const { error } = await admin
      .from("team_invitations")
      .update({ status: "revoked", revoked_at: new Date().toISOString() })
      .eq("id", invite.id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    await logRoleChangeAudit({
      actorId: auth.context.userId,
      actorEmail: auth.context.email,
      targetEmail: invite.email,
      action: "invitation_revoked",
      previousRole: invite.role,
      details: `${auth.context.profile.fullName} revoked invitation for ${invite.email}`,
    });
    return NextResponse.json({ ok: true, status: "revoked" });
  }

  // Resend with fresh token and 7-day expiry using canonical origin
  const nextToken = randomUUID();
  const nextExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  await admin
    .from("team_invitations")
    .update({
      status: "pending",
      token: nextToken,
      expires_at: nextExpiry,
      revoked_at: null,
      accepted_at: null,
    })
    .eq("id", invite.id);

  const origin = getAppOrigin(request);
  const acceptUrl = `${origin}/accept-invite?token=${encodeURIComponent(nextToken)}`;

  let emailSent = true;
  let emailWarning: string | undefined;
  let deliveryMethod: "invite" | "recovery" | "none" = "invite";
  const { error: emailErr } = await admin.auth.admin.inviteUserByEmail(
    invite.email,
    {
      redirectTo: acceptUrl,
      data: {
        full_name: invite.full_name,
        role: invite.role,
        invitation_token: nextToken,
      },
    },
  );
  if (emailErr) {
    const alreadyExists = /already\s+(been\s+)?registered|already\s+exists/i.test(
      emailErr.message,
    );
    if (alreadyExists) {
      const { error: recoveryErr } = await admin.auth.resetPasswordForEmail(
        invite.email,
        { redirectTo: acceptUrl },
      );
      if (recoveryErr) {
        emailSent = false;
        deliveryMethod = "none";
        emailWarning = `Auth user already exists, and fallback email failed: ${recoveryErr.message}`;
      } else {
        emailSent = true;
        deliveryMethod = "recovery";
      }
    } else {
      emailSent = false;
      deliveryMethod = "none";
      emailWarning = emailErr.message;
    }
  }

  await logRoleChangeAudit({
    actorId: auth.context.userId,
    actorEmail: auth.context.email,
    targetEmail: invite.email,
    action: "invitation_resent",
    newRole: invite.role,
    details: `${auth.context.profile.fullName} resent invitation to ${invite.email} (emailSent=${emailSent}, method=${deliveryMethod})`,
  });

  return NextResponse.json({
    ok: true,
    status: "pending",
    acceptUrl,
    emailSent,
    deliveryMethod,
    emailWarning,
  });
}
