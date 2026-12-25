import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  logRoleChangeAudit,
  requireSuperAdminProfile,
} from "@/lib/services/rbac-server";
import { transferOwnershipSchema } from "@/lib/validations/schemas";

export async function POST(request: Request) {
  const auth = await requireSuperAdminProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = transferOwnershipSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Explicit confirmation ('TRANSFER OWNERSHIP') and target user are required." },
      { status: 400 },
    );
  }

  if (parsed.data.targetUserId === auth.context.userId) {
    return NextResponse.json(
      { error: "You are already the Super Admin." },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: target } = await admin
    .from("profiles")
    .select("*")
    .eq("id", parsed.data.targetUserId)
    .maybeSingle();

  if (!target || target.account_status !== "active" || !target.is_active) {
    return NextResponse.json(
      { error: "Target user must be an active, verified workspace member." },
      { status: 400 },
    );
  }

  // Step 1: Promote new Super Admin FIRST so there is never zero Super Admins
  const { error: promoteErr } = await admin
    .from("profiles")
    .update({ role: "super_admin", account_status: "active", is_active: true })
    .eq("id", target.id);

  if (promoteErr) {
    return NextResponse.json({ error: promoteErr.message }, { status: 500 });
  }

  // Step 2: Safely transition former Super Admin to Admin (preserving account & history)
  const { error: demoteErr } = await admin
    .from("profiles")
    .update({ role: "admin", account_status: "active", is_active: true })
    .eq("id", auth.context.userId);

  if (demoteErr) {
    // Roll back promotion if demotion failed
    await admin
      .from("profiles")
      .update({ role: target.role })
      .eq("id", target.id);
    return NextResponse.json({ error: demoteErr.message }, { status: 500 });
  }

  await logRoleChangeAudit({
    actorId: auth.context.userId,
    actorEmail: auth.context.email,
    targetProfileId: target.id,
    targetEmail: target.email,
    action: "ownership_transferred",
    previousRole: target.role,
    newRole: "super_admin",
    previousStatus: target.account_status,
    newStatus: "active",
    details: `${auth.context.email} transferred Super Admin ownership to ${target.email}`,
  });

  return NextResponse.json({ ok: true, redirectTo: "/admin" });
}
