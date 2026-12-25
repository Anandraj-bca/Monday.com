import { NextResponse } from "next/server";
import { executeWorkspaceAiAction } from "@/lib/services/ai-service";
import { readLocalWorkspaceState } from "@/lib/services/local-store";
import { getAiConfigurationStatus, isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { aiRequestSchema } from "@/lib/validations/schemas";
import type { WorkspaceState } from "@/types/domain";

export async function GET() {
  return NextResponse.json(getAiConfigurationStatus());
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = aiRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid AI request payload", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  let state: WorkspaceState;
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const [wsRes, profilesRes, boardsRes, tasksRes, commentsRes] = await Promise.all([
      supabase.from("workspaces").select("*").limit(1),
      supabase.from("profiles").select("*"),
      supabase.from("boards").select("*"),
      supabase.from("tasks").select("*"),
      supabase.from("task_comments").select("*"),
    ]);
    state = {
      workspace: {
        id: wsRes.data?.[0]?.id ?? "",
        name: wsRes.data?.[0]?.name ?? "Main workspace",
        slug: wsRes.data?.[0]?.slug ?? "main-workspace",
        description: wsRes.data?.[0]?.description ?? "",
        createdAt: wsRes.data?.[0]?.created_at ?? new Date().toISOString(),
      },
      profiles: (profilesRes.data ?? []).map((p: Record<string, unknown>) => ({
        id: String(p.id),
        fullName: String(p.full_name),
        email: String(p.email),
        avatarUrl: null,
        avatarColor: String(p.avatar_color ?? "#0073ea"),
        department: String(p.department ?? "Operations"),
        designation: String(p.designation ?? "Team Member"),
        role: (p.role as "admin" | "manager" | "member") ?? "member",
        isActive: Boolean(p.is_active ?? true),
        createdAt: String(p.created_at ?? ""),
      })),
      invitations: [],
      boards: (boardsRes.data ?? []).map((b: Record<string, unknown>) => ({
        id: String(b.id),
        workspaceId: String(b.workspace_id),
        name: String(b.name),
        description: String(b.description ?? ""),
        color: String(b.color ?? "#0073ea"),
        isFavorite: Boolean(b.is_favorite),
        activeView: (b.active_view as "table" | "kanban") ?? "table",
        visibleColumns: ["owner", "status", "dueDate", "lastUpdated", "files", "priority"],
        createdBy: String(b.created_by ?? ""),
        position: Number(b.position ?? 0),
        createdAt: String(b.created_at ?? ""),
        updatedAt: String(b.updated_at ?? ""),
      })),
      groups: [],
      tasks: (tasksRes.data ?? []).map((t: Record<string, unknown>) => ({
        id: String(t.id),
        boardId: String(t.board_id),
        groupId: String(t.group_id),
        title: String(t.title),
        description: String(t.description ?? ""),
        ownerId: (t.owner_id as string | null) ?? null,
        assigneeIds: Array.isArray(t.assignee_ids) ? (t.assignee_ids as string[]) : [],
        status: t.status as WorkspaceState["tasks"][number]["status"],
        priority: t.priority as WorkspaceState["tasks"][number]["priority"],
        dueDate: (t.due_date as string | null) ?? null,
        position: Number(t.position ?? 0),
        createdBy: String(t.created_by ?? ""),
        updatedBy: String(t.updated_by ?? ""),
        createdAt: String(t.created_at ?? ""),
        updatedAt: String(t.updated_at ?? ""),
      })),
      attachments: [],
      comments: (commentsRes.data ?? []).map((c: Record<string, unknown>) => ({
        id: String(c.id),
        taskId: String(c.task_id),
        authorId: String(c.author_id ?? ""),
        body: String(c.body),
        createdAt: String(c.created_at ?? ""),
      })),
      activities: [],
      automations: [],
      notifications: [],
      widgets: [],
      meetings: [],
      knowledgeFiles: [],
      currentUserId: user.id,
      persistenceMode: "supabase",
    };
  } else {
    state = await readLocalWorkspaceState();
  }

  const result = await executeWorkspaceAiAction({
    action: parsed.data.action,
    prompt: parsed.data.prompt,
    state,
    boardId: parsed.data.boardId,
    taskId: parsed.data.taskId,
  });

  return NextResponse.json(result);
}
