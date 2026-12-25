import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAuthenticatedProfile } from "@/lib/services/rbac-server";
import { updateSelfProfileSchema } from "@/lib/validations/schemas";

export async function PATCH(request: Request) {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  // Explicitly reject privilege-escalation fields
  if (
    body &&
    typeof body === "object" &&
    ("role" in body || "accountStatus" in body || "isActive" in body || "email" in body)
  ) {
    return NextResponse.json(
      { error: "Role, email, and account status cannot be modified here." },
      { status: 403 },
    );
  }

  const parsed = updateSelfProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid profile update" },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: updated, error } = await admin
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      designation: parsed.data.designation,
    })
    .eq("id", auth.context.userId)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, profile: updated });
}
