import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  requireAdminProfile,
  requireAuthenticatedProfile,
} from "@/lib/services/rbac-server";
import { createBoardSchema, updateBoardSchema } from "@/lib/validations/schemas";

export async function GET() {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error, code: auth.code },
      { status: auth.status },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: boards, error } = await admin
    .from("boards")
    .select("*")
    .order("position");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (
    auth.context.profile.role === "admin" ||
    auth.context.profile.role === "super_admin"
  ) {
    return NextResponse.json({ boards: boards ?? [] });
  }

  // Employees only view boards they are explicitly assigned to or have tasks in.
  const [{ data: memberships }, { data: tasks }] = await Promise.all([
    admin
      .from("board_members")
      .select("board_id")
      .eq("user_id", auth.context.userId),
    admin
      .from("tasks")
      .select("board_id, owner_id, assignee_ids, created_by"),
  ]);

  const allowedBoardIds = new Set<string>(
    (memberships ?? []).map((m) => m.board_id),
  );
  for (const t of tasks ?? []) {
    const assignees = Array.isArray(t.assignee_ids) ? t.assignee_ids : [];
    if (
      t.owner_id === auth.context.userId ||
      t.created_by === auth.context.userId ||
      assignees.includes(auth.context.userId)
    ) {
      allowedBoardIds.add(t.board_id);
    }
  }

  return NextResponse.json({
    boards: (boards ?? []).filter((b) => allowedBoardIds.has(b.id)),
  });
}

export async function POST(request: Request) {
  const auth = await requireAdminProfile();
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error, code: auth.code },
      { status: auth.status },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = createBoardSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid board payload", issues: parsed.error.flatten() },
      { status: 400 },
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

  const { data: board, error } = await admin
    .from("boards")
    .insert({
      workspace_id: ws.id,
      name: parsed.data.name,
      description: parsed.data.description,
      color: parsed.data.color,
      created_by: auth.context.userId,
    })
    .select()
    .single();

  if (error || !board) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create board" },
      { status: 500 },
    );
  }

  await Promise.all([
    admin.from("task_groups").insert([
      { board_id: board.id, title: "To-Do", color: "#0073ea", position: 0 },
      { board_id: board.id, title: "In Progress", color: "#fdab3d", position: 1 },
      { board_id: board.id, title: "Completed", color: "#00c875", position: 2 },
    ]),
    admin.from("board_members").upsert({
      board_id: board.id,
      user_id: auth.context.userId,
    }),
    admin.from("task_activity").insert({
      board_id: board.id,
      actor_id: auth.context.userId,
      action: "board_created",
      entity_type: "board",
      summary: `${auth.context.profile.fullName} created board "${board.name}"`,
    }),
  ]);

  return NextResponse.json({ board });
}

export async function PATCH(request: Request) {
  const auth = await requireAdminProfile();
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error, code: auth.code },
      { status: auth.status },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = updateBoardSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid board update", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const updates: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) updates.name = parsed.data.name;
  if (parsed.data.description !== undefined)
    updates.description = parsed.data.description;
  if (parsed.data.isFavorite !== undefined)
    updates.is_favorite = parsed.data.isFavorite;
  if (parsed.data.activeView !== undefined)
    updates.active_view = parsed.data.activeView;
  if (parsed.data.visibleColumns !== undefined)
    updates.visible_columns = parsed.data.visibleColumns;

  const admin = createSupabaseAdminClient();
  const { data: board, error } = await admin
    .from("boards")
    .update(updates)
    .eq("id", parsed.data.id)
    .select()
    .single();

  if (error || !board) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to update board" },
      { status: 500 },
    );
  }

  return NextResponse.json({ board });
}

export async function DELETE(request: Request) {
  const auth = await requireAdminProfile();
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error, code: auth.code },
      { status: auth.status },
    );
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Board id required" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("boards").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ deleted: true });
}
