import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  requireAuthenticatedProfile,
  requireSuperAdminProfile,
} from "@/lib/services/rbac-server";
import { buildMeetingIntegrationStatuses } from "@/lib/services/meeting-integrations";
import { updateIntegrationSchema } from "@/lib/validations/meetings";

export async function GET() {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const admin = createSupabaseAdminClient();
  const { data } = await admin.from("meeting_integrations").select("*");
  const integrations = buildMeetingIntegrationStatuses(data ?? []);

  return NextResponse.json({ ok: true, integrations });
}

export async function PATCH(request: Request) {
  const auth = await requireSuperAdminProfile();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error, code: auth.code }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  const parsed = updateIntegrationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid integration payload" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: ws } = await admin.from("workspaces").select("id").limit(1).single();
  if (!ws) {
    return NextResponse.json({ error: "Workspace missing" }, { status: 404 });
  }

  const statuses = buildMeetingIntegrationStatuses([]);
  const adapterStatus = statuses.find((s) => s.provider === parsed.data.provider);
  if (!adapterStatus?.configured && parsed.data.status === "connected") {
    return NextResponse.json(
      {
        error: `Missing server credentials (${adapterStatus?.missingEnvVars.join(", ")}). Add them in Vercel Environment Variables before enabling ${adapterStatus?.label}.`,
      },
      { status: 400 },
    );
  }

  const { data, error } = await admin
    .from("meeting_integrations")
    .upsert(
      {
        workspace_id: ws.id,
        provider: parsed.data.provider,
        status: parsed.data.status,
        account_email: parsed.data.accountEmail,
        connected_by: auth.context.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "workspace_id,provider" },
    )
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, integration: data });
}
