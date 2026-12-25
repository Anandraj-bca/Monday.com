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

  const updates: Record<string, unknown> = {
    role: nextRole,
    account_status: nextStatus,
    is_active: nextIsActive,
  };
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

  await logRoleChangeAudit({
    actorId: auth.context.userId,
    actorEmail: auth.context.email,
    targetProfileId: target.id,
    targetEmail: target.email,
    action: target.role !== nextRole ? "role_changed" : "status_changed",
    previousRole: target.role,
    newRole: nextRole,
    previousStatus: target.account_status,
    newStatus: nextStatus,
    details: `${auth.context.profile.fullName} updated ${target.full_name} (${target.email}): role ${target.role} → ${nextRole}, status ${target.account_status} → ${nextStatus}`,
  });

  return NextResponse.json({ ok: true, profile: updated });
}
