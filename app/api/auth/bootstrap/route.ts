import { NextResponse } from "next/server";
import { z } from "zod";
import { isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { strictEmailSchema } from "@/lib/validations/schemas";

const bootstrapSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(80),
  email: strictEmailSchema,
  password: z.string().min(8, "Password must be at least 8 characters"),
  department: z.string().trim().min(1).max(60).optional().default("Leadership & Operations"),
  designation: z.string().trim().min(1).max(60).optional().default("Workspace Admin"),
});

export async function GET() {
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) {
    return NextResponse.json({
      supabaseConfigured: isSupabaseConfigured(),
      needsInitialAdmin: false,
    });
  }

  try {
    const admin = createSupabaseAdminClient();
    const { count, error } = await admin
      .from("profiles")
      .select("id", { count: "exact", head: true });

    if (error) {
      return NextResponse.json({
        supabaseConfigured: true,
        needsInitialAdmin: false,
        error: error.message,
      });
    }

    return NextResponse.json({
      supabaseConfigured: true,
      needsInitialAdmin: (count ?? 0) === 0,
    });
  } catch {
    return NextResponse.json({
      supabaseConfigured: true,
      needsInitialAdmin: false,
    });
  }
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) {
    return NextResponse.json(
      { error: "Supabase service credentials are not configured." },
      { status: 400 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = bootstrapSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid admin setup data", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { count, error: countErr } = await admin
    .from("profiles")
    .select("id", { count: "exact", head: true });

  if (countErr) {
    return NextResponse.json({ error: countErr.message }, { status: 500 });
  }

  if ((count ?? 0) > 0) {
    return NextResponse.json(
      { error: "Workspace already has registered members. Please sign in normally." },
      { status: 409 },
    );
  }

  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: { full_name: parsed.data.fullName },
  });

  if (createErr || !created.user) {
    return NextResponse.json(
      { error: createErr?.message ?? "Unable to create initial admin user." },
      { status: 400 },
    );
  }

  const { error: profileErr } = await admin
    .from("profiles")
    .upsert({
      id: created.user.id,
      full_name: parsed.data.fullName,
      email: parsed.data.email,
      department: parsed.data.department,
      designation: parsed.data.designation,
      role: "admin",
      is_active: true,
    });

  if (profileErr) {
    return NextResponse.json({ error: profileErr.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, userId: created.user.id });
}
