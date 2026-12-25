import { NextResponse } from "next/server";
import { mutateLocalWorkspace, readLocalWorkspaceState } from "@/lib/services/local-store";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createTaskSchema, updateTaskSchema } from "@/lib/validations/schemas";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const boardId = searchParams.get("boardId");
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    let query = supabase.from("tasks").select("*").order("position");
    if (boardId) query = query.eq("board_id", boardId);
    const { data, error } = await query;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ tasks: data });
  }
  const state = await readLocalWorkspaceState();
  const tasks = boardId
    ? state.tasks.filter((t) => t.boardId === boardId)
    : state.tasks;
  return NextResponse.json({ tasks });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = createTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid task payload", issues: parsed.error.flatten() }, { status: 400 });
  }
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { data: task, error } = await supabase
      .from("tasks")
      .insert({
        board_id: parsed.data.boardId,
        group_id: parsed.data.groupId,
        title: parsed.data.title,
        description: parsed.data.description,
        owner_id: parsed.data.ownerId,
        assignee_ids: parsed.data.assigneeIds,
        status: parsed.data.status,
        priority: parsed.data.priority,
        due_date: parsed.data.dueDate,
        created_by: user.id,
        updated_by: user.id,
      })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ task });
  }
  const state = await mutateLocalWorkspace({ type: "create_task", payload: parsed.data });
  return NextResponse.json({ state });
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = updateTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid task update", issues: parsed.error.flatten() }, { status: 400 });
  }
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const updates: Record<string, unknown> = { updated_by: user.id };
    if (parsed.data.groupId !== undefined) updates.group_id = parsed.data.groupId;
    if (parsed.data.title !== undefined) updates.title = parsed.data.title;
    if (parsed.data.description !== undefined) updates.description = parsed.data.description;
    if (parsed.data.ownerId !== undefined) updates.owner_id = parsed.data.ownerId;
    if (parsed.data.assigneeIds !== undefined) updates.assignee_ids = parsed.data.assigneeIds;
    if (parsed.data.status !== undefined) updates.status = parsed.data.status;
    if (parsed.data.priority !== undefined) updates.priority = parsed.data.priority;
    if (parsed.data.dueDate !== undefined) updates.due_date = parsed.data.dueDate;
    if (parsed.data.position !== undefined) updates.position = parsed.data.position;

    const { data: task, error } = await supabase
      .from("tasks")
      .update(updates)
      .eq("id", parsed.data.id)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ task });
  }
  const state = await mutateLocalWorkspace({ type: "update_task", payload: parsed.data });
  return NextResponse.json({ state });
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Task id required" }, { status: 400 });
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("tasks").delete().eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ deleted: true });
  }
  const state = await mutateLocalWorkspace({ type: "delete_task", payload: { id } });
  return NextResponse.json({ deleted: true, state });
}
