import { NextResponse } from "next/server";
import { mutateLocalWorkspace, readLocalWorkspaceState } from "@/lib/services/local-store";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createBoardSchema, updateBoardSchema } from "@/lib/validations/schemas";

export async function GET() {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.from("boards").select("*").order("position");
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ boards: data });
  }
  const state = await readLocalWorkspaceState();
  return NextResponse.json({ boards: state.boards });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = createBoardSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid board payload", issues: parsed.error.flatten() }, { status: 400 });
  }
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { data: ws } = await supabase.from("workspaces").select("id").limit(1).single();
    if (!ws) return NextResponse.json({ error: "Workspace missing" }, { status: 404 });
    const { data: board, error } = await supabase
      .from("boards")
      .insert({
        workspace_id: ws.id,
        name: parsed.data.name,
        description: parsed.data.description,
        color: parsed.data.color,
        created_by: user.id,
      })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await supabase.from("task_groups").insert([
      { board_id: board.id, title: "To-Do", color: "#0073ea", position: 0 },
      { board_id: board.id, title: "In Progress", color: "#fdab3d", position: 1 },
      { board_id: board.id, title: "Completed", color: "#00c875", position: 2 },
    ]);
    return NextResponse.json({ board });
  }
  const state = await mutateLocalWorkspace({ type: "create_board", payload: parsed.data });
  return NextResponse.json({ board: state.boards[state.boards.length - 1], state });
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = updateBoardSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid board update", issues: parsed.error.flatten() }, { status: 400 });
  }
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const updates: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.description !== undefined) updates.description = parsed.data.description;
    if (parsed.data.isFavorite !== undefined) updates.is_favorite = parsed.data.isFavorite;
    if (parsed.data.activeView !== undefined) updates.active_view = parsed.data.activeView;
    if (parsed.data.visibleColumns !== undefined) updates.visible_columns = parsed.data.visibleColumns;
    const { data, error } = await supabase.from("boards").update(updates).eq("id", parsed.data.id).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ board: data });
  }
  const state = await mutateLocalWorkspace({ type: "update_board", payload: parsed.data });
  return NextResponse.json({ state });
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Board id required" }, { status: 400 });
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("boards").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ deleted: true });
  }
  const state = await mutateLocalWorkspace({ type: "delete_board", payload: { id } });
  return NextResponse.json({ deleted: true, state });
}
