import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  canAssignActiveAdminSlot,
  getMaxActiveAdmins,
  requireAdminProfile,
} from "@/lib/services/rbac-server";
import { updateMemberSchema } from "@/lib/validations/schemas";

export async function PATCH(request: Request) {
  const auth = await requireAdminProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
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

  const nextRole = parsed.data.role ?? target.role;
  const nextStatus =
    parsed.data.accountStatus ??
    (parsed.data.isActive !== undefined
      ? parsed.data.isActive
        ? "active"
        : "inactive"
      : (target.account_status ?? (target.is_active ? "active" : "inactive")));
  const nextIsActive = nextStatus === "active";

  // Guard: prevent sole/current admin from accidentally locking themselves out
  if (target.id === auth.context.userId && (nextRole !== "admin" || !nextIsActive)) {
    return NextResponse.json(
      { error: "Administrators cannot demote or deactivate their own active session." },
      { status: 400 },
    );
  }

  // Enforce 5-admin active slot limit when promoting or reactivating an admin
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
          error: `Maximum of ${slot.maxActiveAdmins} active administrators reached.`,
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

  const { data: anyBoard } = await admin
    .from("boards")
    .select("id")
    .limit(1)
    .maybeSingle();

  if (anyBoard) {
    if (nextRole !== target.role) {
      await admin.from("task_activity").insert({
        board_id: anyBoard.id,
        actor_id: auth.context.userId,
        action: "role_changed",
        entity_type: "profile",
        field_name: "role",
        old_value: target.role,
        new_value: nextRole,
        summary: `${auth.context.profile.fullName} changed ${target.full_name}'s role from ${target.role} to ${nextRole}`,
      });
    }
    if (nextStatus !== target.account_status) {
      await admin.from("task_activity").insert({
        board_id: anyBoard.id,
        actor_id: auth.context.userId,
        action: "account_status_changed",
        entity_type: "profile",
        field_name: "account_status",
        old_value: target.account_status ?? "active",
        new_value: nextStatus,
        summary: `${auth.context.profile.fullName} set ${target.full_name}'s status to ${nextStatus}`,
      });
    }
  }

  return NextResponse.json({ ok: true, profile: updated });
}
