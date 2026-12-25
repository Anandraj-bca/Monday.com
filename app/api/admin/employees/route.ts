import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  canAssignActiveAdminSlot,
  getMaxActiveAdmins,
  isSuperAdminRole,
  logRoleChangeAudit,
  requireAdminProfile,
} from "@/lib/services/rbac-server";
import { updateMemberSchema } from "@/lib/validations/schemas";

export async function PATCH(request: Request) {
  const auth = await requireAdminProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = updateMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid member update" },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: target, error: targetErr } = await admin
    .from("profiles")
    .select("*")
    .eq("id", parsed.data.id)
    .maybeSingle();

  if (targetErr || !target) {
    return NextResponse.json({ error: "Employee profile not found." }, { status: 404 });
  }

  const actorIsSuperAdmin = isSuperAdminRole(auth.context.profile.role);

  // Nobody can modify a Super Admin account through standard employee editing
  if (target.role === "super_admin") {
    return NextResponse.json(
      {
        error: "The Super Admin account cannot be modified, demoted, or suspended here. Use explicit Ownership Transfer.",
        code: "SUPER_ADMIN_PROTECTED",
      },
      { status: 403 },
    );
  }

  const nextRole = parsed.data.role ?? target.role;
  const nextStatus =
    parsed.data.accountStatus ??
    (parsed.data.isActive !== undefined
      ? parsed.data.isActive
        ? "active"
        : "inactive"
      : (target.account_status ?? (target.is_active ? "active" : "inactive")));
  const nextIsActive = nextStatus === "active";

  // Only Super Admin can promote/demote/suspend/deactivate Admin accounts
  const touchesAdminRole = nextRole === "admin" || target.role === "admin";
  if (touchesAdminRole && !actorIsSuperAdmin) {
    return NextResponse.json(
      {
        error: "Only the Super Admin can promote employees to Admin or modify Admin privileges.",
        code: "SUPER_ADMIN_REQUIRED",
      },
      { status: 403 },
    );
  }

  // Prevent current user from accidentally locking themselves out
  if (target.id === auth.context.userId && (nextRole !== target.role || !nextIsActive)) {
    return NextResponse.json(
      { error: "You cannot demote or deactivate your own active session." },
      { status: 400 },
    );
  }

  // Enforce 5-admin active slot limit (Super Admin does NOT count toward limit)
  if (nextRole === "admin" && nextStatus === "active") {
    const [{ data: allProfiles }, maxAdmins] = await Promise.all([
      admin.from("profiles").select("id, role, account_status, is_active"),
      getMaxActiveAdmins(),
    ]);
    const slot = canAssignActiveAdminSlot({
      profiles: allProfiles ?? [],
      maxActiveAdmins: maxAdmins,
      targetProfileId: target.id,
    });
    if (!slot.allowed) {
      return NextResponse.json(
        {
          error: `Maximum of ${slot.maxActiveAdmins} active additional administrators reached.`,
          code: "ADMIN_LIMIT_REACHED",
        },
        { status: 409 },
      );
    }
  }

  // Only Super Admin can edit another user's name or email address
  const changesIdentity =
    (parsed.data.email !== undefined &&
      parsed.data.email.toLowerCase() !== String(target.email).toLowerCase()) ||
    (parsed.data.fullName !== undefined &&
      parsed.data.fullName !== target.full_name);
  if (changesIdentity && !actorIsSuperAdmin) {
    return NextResponse.json(
      {
        error: "Only the Super Admin can change an employee's name or email address.",
        code: "SUPER_ADMIN_REQUIRED",
      },
      { status: 403 },
    );
  }

  // Check for duplicate email when changing email address
  if (
    parsed.data.email !== undefined &&
    parsed.data.email.toLowerCase() !== String(target.email).toLowerCase()
  ) {
    const { data: existingEmail } = await admin
      .from("profiles")
      .select("id")
      .ilike("email", parsed.data.email)
      .maybeSingle();
    if (existingEmail && existingEmail.id !== target.id) {
      return NextResponse.json(
        { error: "Another workspace account already uses that email address." },
        { status: 409 },
      );
    }

    const { error: authEmailErr } = await admin.auth.admin.updateUserById(target.id, {
      email: parsed.data.email,
      email_confirm: true,
      user_metadata: {
        full_name: parsed.data.fullName ?? target.full_name,
      },
    });
    if (authEmailErr) {
      return NextResponse.json(
        { error: `Failed to update login email: ${authEmailErr.message}` },
        { status: 400 },
      );
    }
  } else if (parsed.data.fullName !== undefined && parsed.data.fullName !== target.full_name) {
    await admin.auth.admin.updateUserById(target.id, {
      user_metadata: { full_name: parsed.data.fullName },
    });
  }

  const updates: Record<string, unknown> = {
    role: nextRole,
    account_status: nextStatus,
    is_active: nextIsActive,
  };
  if (parsed.data.fullName !== undefined) updates.full_name = parsed.data.fullName;
  if (parsed.data.email !== undefined) updates.email = parsed.data.email;
  if (parsed.data.department !== undefined) updates.department = parsed.data.department;
  if (parsed.data.designation !== undefined) updates.designation = parsed.data.designation;

  const { data: updated, error: updErr } = await admin
    .from("profiles")
    .update(updates)
    .eq("id", target.id)
    .select()
    .single();

  if (updErr) {
    const isLimit = updErr.message.includes("ADMIN_LIMIT_REACHED");
    return NextResponse.json(
      { error: updErr.message },
      { status: isLimit ? 409 : 500 },
    );
  }

  // Keep matching invitation record email/name synchronized cleanly
  if (
    (parsed.data.email !== undefined &&
      parsed.data.email.toLowerCase() !== String(target.email).toLowerCase()) ||
    (parsed.data.fullName !== undefined &&
      parsed.data.fullName !== target.full_name)
  ) {
    await admin
      .from("team_invitations")
      .update({
        email: parsed.data.email ?? target.email,
        full_name: parsed.data.fullName ?? target.full_name,
        role: nextRole === "admin" ? "admin" : "employee",
      })
      .ilike("email", target.email);
  }

  const changedParts: string[] = [];
  if (parsed.data.fullName && parsed.data.fullName !== target.full_name) {
    changedParts.push(`name "${target.full_name}" → "${parsed.data.fullName}"`);
  }
  if (
    parsed.data.email &&
    parsed.data.email.toLowerCase() !== String(target.email).toLowerCase()
  ) {
    changedParts.push(`email ${target.email} → ${parsed.data.email}`);
  }
  if (target.role !== nextRole) {
    changedParts.push(`role ${target.role} → ${nextRole}`);
  }
  if (target.account_status !== nextStatus) {
    changedParts.push(`status ${target.account_status} → ${nextStatus}`);
  }

  await logRoleChangeAudit({
    actorId: auth.context.userId,
    actorEmail: auth.context.email,
    targetProfileId: target.id,
    targetEmail: parsed.data.email ?? target.email,
    action:
      parsed.data.email && parsed.data.email !== target.email
        ? "user_identity_updated"
        : target.role !== nextRole
          ? "role_changed"
          : "status_changed",
    previousRole: target.role,
    newRole: nextRole,
    previousStatus: target.account_status,
    newStatus: nextStatus,
    details: `${auth.context.profile.fullName} updated ${updated.full_name} (${updated.email}): ${changedParts.join(", ") || "profile details updated"}`,
  });

  return NextResponse.json({ ok: true, profile: updated });
}
