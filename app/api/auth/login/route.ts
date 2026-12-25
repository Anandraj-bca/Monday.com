import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/supabase/config";
import { loginSchema } from "@/lib/validations/schemas";
import { validateProfileAccess } from "@/lib/services/rbac-server";

export async function POST(request: Request) {
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) {
    return NextResponse.json(
      { error: "Authentication service is not configured." },
      { status: 503 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Invalid login credentials";
    return NextResponse.json(
      { error: firstIssue, issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: authData, error: signInError } =
    await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

  if (signInError || !authData.user) {
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 },
    );
  }

  const admin = createSupabaseAdminClient();
  const [{ data: profile }, { data: invRows }] = await Promise.all([
    admin.from("profiles").select("*").eq("id", authData.user.id).maybeSingle(),
    admin
      .from("team_invitations")
      .select("status, expires_at, revoked_at")
      .ilike("email", authData.user.email ?? parsed.data.email)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);

  const access = validateProfileAccess({
    emailConfirmedAt: authData.user.email_confirmed_at,
    profile,
    latestInvitation: invRows?.[0] ?? null,
  });

  if (!access.ok) {
    await supabase.auth.signOut();
    return NextResponse.json(
      { error: access.error, code: access.code },
      { status: access.status },
    );
  }

  return NextResponse.json({
    ok: true,
    role: access.profile.role,
    redirectTo: access.redirectTo,
    profile: {
      id: access.profile.id,
      fullName: access.profile.fullName,
      email: access.profile.email,
      role: access.profile.role,
    },
  });
}
