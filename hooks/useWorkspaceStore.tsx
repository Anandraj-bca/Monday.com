"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { fetchSupabaseWorkspaceState } from "@/lib/services/supabase-workspace-service";
import type { LocalMutationAction } from "@/lib/services/local-store";
import { STATUS_MAP } from "@/config/statuses";
import type {
  BoardAutomation,
  BoardColumnKey,
  BoardViewMode,
  DashboardWidgetType,
  EmployeeProfile,
  TaskPriority,
  TaskStatus,
  UserRole,
  WorkspaceState,
} from "@/types/domain";
import { useToast } from "./useToast";

interface WorkspaceContextValue {
  state: WorkspaceState | null;
  loading: boolean;
  error: string | null;
  currentUser: EmployeeProfile | null;
  unreadNotificationsCount: number;
  isAiPanelOpen: boolean;
  setAiPanelOpen: (open: boolean) => void;
  aiInitialPrompt: string | null;
  openAiWithPrompt: (prompt: string) => void;
  refreshState: () => Promise<void>;
  createBoard: (input: { name: string; description?: string; color?: string }) => Promise<string | null>;
  updateBoard: (input: {
    id: string;
    name?: string;
    description?: string;
    isFavorite?: boolean;
    activeView?: BoardViewMode;
    visibleColumns?: BoardColumnKey[];
  }) => Promise<void>;
  deleteBoard: (id: string) => Promise<void>;
  createGroup: (input: { boardId: string; title: string; color?: string }) => Promise<void>;
  updateGroup: (input: {
    id: string;
    title?: string;
    color?: string;
    isCollapsed?: boolean;
    position?: number;
  }) => Promise<void>;
  deleteGroup: (id: string) => Promise<void>;
  createTask: (input: {
    boardId: string;
    groupId: string;
    title: string;
    description?: string;
    ownerId?: string | null;
    assigneeIds?: string[];
    status?: TaskStatus;
    priority?: TaskPriority;
    dueDate?: string | null;
  }) => Promise<void>;
  updateTask: (input: {
    id: string;
    groupId?: string;
    title?: string;
    description?: string;
    ownerId?: string | null;
    assigneeIds?: string[];
    status?: TaskStatus;
    priority?: TaskPriority;
    dueDate?: string | null;
    position?: number;
  }) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  createComment: (taskId: string, body: string) => Promise<void>;
  uploadAttachment: (taskId: string, file: File) => Promise<void>;
  deleteAttachment: (id: string) => Promise<void>;
  toggleAutomation: (id: string, isEnabled: boolean) => Promise<void>;
  createAutomation: (input: {
    boardId: string;
    name: string;
    triggerType: BoardAutomation["triggerType"];
    triggerStatus?: TaskStatus;
    actionType: BoardAutomation["actionType"];
    targetGroupTitle?: string;
  }) => Promise<void>;
  markNotificationRead: (input: { id?: string; all?: boolean }) => Promise<void>;
  inviteMember: (input: {
    fullName: string;
    email: string;
    department: string;
    designation: string;
    role: UserRole;
  }) => Promise<void>;
  updateMember: (input: {
    id: string;
    role?: UserRole;
    department?: string;
    designation?: string;
    isActive?: boolean;
  }) => Promise<void>;
  addWidget: (input: {
    widgetType: DashboardWidgetType;
    title: string;
    boardId?: string | null;
  }) => Promise<void>;
  removeWidget: (id: string) => Promise<void>;
  createMeeting: (input: {
    title: string;
    boardId?: string | null;
    durationMinutes: number;
    participants: string[];
    summary: string;
    actionItems: string[];
  }) => Promise<void>;
  createKnowledge: (input: { title: string; category: string; content: string }) => Promise<void>;
  switchUser: (userId: string) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<WorkspaceState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAiPanelOpen, setAiPanelOpen] = useState(false);
  const [aiInitialPrompt, setAiInitialPrompt] = useState<string | null>(null);
  const { toast } = useToast();
  const supabaseMode = isSupabaseConfigured();

  const refreshState = useCallback(async () => {
    try {
      if (supabaseMode) {
        const next = await fetchSupabaseWorkspaceState();
        setState(next);
        setError(null);
      } else {
        const res = await fetch("/api/workspace-state", { cache: "no-store" });
        if (!res.ok) throw new Error("Failed to load workspace state");
        const next = (await res.json()) as WorkspaceState;
        setState(next);
        setError(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load workspace");
    } finally {
      setLoading(false);
    }
  }, [supabaseMode]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshState();
    }, 0);
    return () => clearTimeout(timer);
  }, [refreshState]);

  useEffect(() => {
    if (!supabaseMode) return;
    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel("vimi-workspace-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "tasks" },
        () => {
          void refreshState();
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "task_groups" },
        () => {
          void refreshState();
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "boards" },
        () => {
          void refreshState();
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "task_comments" },
        () => {
          void refreshState();
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications" },
        () => {
          void refreshState();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabaseMode, refreshState]);

  const mutateLocal = useCallback(
    async (action: LocalMutationAction): Promise<WorkspaceState | null> => {
      const res = await fetch("/api/workspace-state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        toast({
          title: "Action failed",
          description: body.error ?? "Unable to save changes",
          variant: "error",
        });
        return null;
      }
      const next = (await res.json()) as WorkspaceState;
      setState(next);
      return next;
    },
    [toast],
  );

  const openAiWithPrompt = useCallback((prompt: string) => {
    setAiInitialPrompt(prompt);
    setAiPanelOpen(true);
  }, []);

  const createBoard = useCallback(
    async (input: { name: string; description?: string; color?: string }) => {
      if (supabaseMode) {
        const res = await fetch("/api/boards", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        const data = (await res.json()) as { board?: { id: string }; error?: string };
        if (!res.ok) {
          toast({ title: "Create board failed", description: data.error, variant: "error" });
          return null;
        }
        await refreshState();
        toast({ title: `Board "${input.name}" created`, variant: "success" });
        return data.board?.id ?? null;
      }
      const prevIds = new Set(state?.boards.map((b) => b.id) ?? []);
      const next = await mutateLocal({ type: "create_board", payload: input });
      if (!next) return null;
      const created = next.boards.find((b) => !prevIds.has(b.id));
      toast({ title: `Board "${input.name}" created`, variant: "success" });
      return created?.id ?? null;
    },
    [supabaseMode, state?.boards, mutateLocal, refreshState, toast],
  );

  const updateBoard = useCallback(
    async (input: {
      id: string;
      name?: string;
      description?: string;
      isFavorite?: boolean;
      activeView?: BoardViewMode;
      visibleColumns?: BoardColumnKey[];
    }) => {
      if (supabaseMode) {
        await fetch("/api/boards", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        await refreshState();
        return;
      }
      await mutateLocal({ type: "update_board", payload: input });
    },
    [supabaseMode, mutateLocal, refreshState],
  );

  const deleteBoard = useCallback(
    async (id: string) => {
      if (supabaseMode) {
        await fetch(`/api/boards?id=${encodeURIComponent(id)}`, { method: "DELETE" });
        await refreshState();
        toast({ title: "Board deleted", variant: "info" });
        return;
      }
      await mutateLocal({ type: "delete_board", payload: { id } });
      toast({ title: "Board deleted", variant: "info" });
    },
    [supabaseMode, mutateLocal, refreshState, toast],
  );

  const createGroup = useCallback(
    async (input: { boardId: string; title: string; color?: string }) => {
      if (supabaseMode) {
        const supabase = createSupabaseBrowserClient();
        await supabase.from("task_groups").insert({
          board_id: input.boardId,
          title: input.title,
          color: input.color ?? "#0073ea",
          position: (state?.groups.filter((g) => g.boardId === input.boardId).length ?? 0),
        });
        await refreshState();
      } else {
        await mutateLocal({ type: "create_group", payload: input });
      }
      toast({ title: `Group "${input.title}" created`, variant: "success" });
    },
    [supabaseMode, state?.groups, mutateLocal, refreshState, toast],
  );

  const updateGroup = useCallback(
    async (input: {
      id: string;
      title?: string;
      color?: string;
      isCollapsed?: boolean;
      position?: number;
    }) => {
      if (supabaseMode) {
        const supabase = createSupabaseBrowserClient();
        const updates: Record<string, unknown> = {};
        if (input.title !== undefined) updates.title = input.title;
        if (input.color !== undefined) updates.color = input.color;
        if (input.isCollapsed !== undefined) updates.is_collapsed = input.isCollapsed;
        if (input.position !== undefined) updates.position = input.position;
        await supabase.from("task_groups").update(updates).eq("id", input.id);
        await refreshState();
        return;
      }
      await mutateLocal({ type: "update_group", payload: input });
    },
    [supabaseMode, mutateLocal, refreshState],
  );

  const deleteGroup = useCallback(
    async (id: string) => {
      if (supabaseMode) {
        const supabase = createSupabaseBrowserClient();
        await supabase.from("task_groups").delete().eq("id", id);
        await refreshState();
      } else {
        await mutateLocal({ type: "delete_group", payload: { id } });
      }
      toast({ title: "Group deleted", variant: "info" });
    },
    [supabaseMode, mutateLocal, refreshState, toast],
  );

  const createTask = useCallback(
    async (input: {
      boardId: string;
      groupId: string;
      title: string;
      description?: string;
      ownerId?: string | null;
      assigneeIds?: string[];
      status?: TaskStatus;
      priority?: TaskPriority;
      dueDate?: string | null;
    }) => {
      if (supabaseMode) {
        const res = await fetch("/api/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        const data = (await res.json().catch(() => ({}))) as {
          task?: { id: string };
          error?: string;
        };
        if (!res.ok) {
          toast({
            title: "Could not add task",
            description: data.error,
            variant: "error",
          });
          return;
        }
        const supabase = createSupabaseBrowserClient();
        if (data.task?.id) {
          await supabase.from("task_activity").insert({
            board_id: input.boardId,
            task_id: data.task.id,
            actor_id: state?.currentUserId || null,
            action: "task_created",
            summary: `Created task "${input.title}"`,
          });
          if (input.ownerId && input.ownerId !== state?.currentUserId) {
            await supabase.from("notifications").insert({
              recipient_id: input.ownerId,
              actor_id: state?.currentUserId || null,
              task_id: data.task.id,
              board_id: input.boardId,
              kind: "assigned",
              title: `Assigned to "${input.title}"`,
              body: "You were assigned to a new task.",
            });
          }
        }
        await refreshState();
      } else {
        await mutateLocal({ type: "create_task", payload: input });
      }
      toast({ title: `Task "${input.title}" added`, variant: "success" });
    },
    [supabaseMode, state?.currentUserId, mutateLocal, refreshState, toast],
  );

  const updateTask = useCallback(
    async (input: {
      id: string;
      groupId?: string;
      title?: string;
      description?: string;
      ownerId?: string | null;
      assigneeIds?: string[];
      status?: TaskStatus;
      priority?: TaskPriority;
      dueDate?: string | null;
      position?: number;
    }) => {
      if (supabaseMode) {
        const supabase = createSupabaseBrowserClient();
        const task = state?.tasks.find((t) => t.id === input.id);
        const updates: Record<string, unknown> = {
          updated_by: state?.currentUserId || null,
        };
        if (input.groupId !== undefined) updates.group_id = input.groupId;
        if (input.title !== undefined) updates.title = input.title;
        if (input.description !== undefined) updates.description = input.description;
        if (input.ownerId !== undefined) updates.owner_id = input.ownerId;
        if (input.assigneeIds !== undefined) updates.assignee_ids = input.assigneeIds;
        if (input.status !== undefined) updates.status = input.status;
        if (input.priority !== undefined) updates.priority = input.priority;
        if (input.dueDate !== undefined) updates.due_date = input.dueDate;
        if (input.position !== undefined) updates.position = input.position;

        // Execute enabled board automations on status change
        if (task && input.status && input.status !== task.status) {
          const matchingAutos = (state?.automations ?? []).filter(
            (au) =>
              au.boardId === task.boardId &&
              au.isEnabled &&
              au.triggerType === "status_changed" &&
              au.triggerStatus === input.status,
          );
          for (const auto of matchingAutos) {
            if (auto.actionType === "move_to_group" && auto.targetGroupTitle) {
              const targetGroup = (state?.groups ?? []).find(
                (g) =>
                  g.boardId === task.boardId &&
                  g.title.toLowerCase() === auto.targetGroupTitle!.toLowerCase(),
              );
              if (targetGroup) updates.group_id = targetGroup.id;
            }
          }
        }

        const { error: updateErr } = await supabase
          .from("tasks")
          .update(updates)
          .eq("id", input.id);
        if (updateErr) {
          toast({
            title: "Task update blocked",
            description: updateErr.message,
            variant: "error",
          });
          return;
        }

        if (task && input.status && input.status !== task.status) {
          await supabase.from("task_activity").insert({
            board_id: task.boardId,
            task_id: task.id,
            actor_id: state?.currentUserId || null,
            action: "status_updated",
            field_name: "status",
            old_value: task.status,
            new_value: input.status,
            summary: `Updated status of "${task.title}" to ${STATUS_MAP[input.status].label}`,
          });
          const recipient = input.ownerId !== undefined ? input.ownerId : task.ownerId;
          if (recipient) {
            await supabase.from("notifications").insert({
              recipient_id: recipient,
              actor_id: state?.currentUserId || null,
              task_id: task.id,
              board_id: task.boardId,
              kind: "updated",
              title: `Status updated on "${task.title}"`,
              body: `Status changed to ${STATUS_MAP[input.status].label}.`,
            });
          }
        }

        if (task && input.ownerId && input.ownerId !== task.ownerId && input.ownerId !== state?.currentUserId) {
          await supabase.from("notifications").insert({
            recipient_id: input.ownerId,
            actor_id: state?.currentUserId || null,
            task_id: task.id,
            board_id: task.boardId,
            kind: "assigned",
            title: `Assigned to "${task.title}"`,
            body: "You were assigned as task owner.",
          });
        }

        await refreshState();
        return;
      }
      await mutateLocal({ type: "update_task", payload: input });
    },
    [
      supabaseMode,
      state?.tasks,
      state?.automations,
      state?.groups,
      state?.currentUserId,
      mutateLocal,
      refreshState,
      toast,
    ],
  );

  const deleteTask = useCallback(
    async (id: string) => {
      if (supabaseMode) {
        await fetch(`/api/tasks?id=${encodeURIComponent(id)}`, { method: "DELETE" });
        await refreshState();
      } else {
        await mutateLocal({ type: "delete_task", payload: { id } });
      }
      toast({ title: "Task deleted", variant: "info" });
    },
    [supabaseMode, mutateLocal, refreshState, toast],
  );

  const createComment = useCallback(
    async (taskId: string, body: string) => {
      if (supabaseMode) {
        const supabase = createSupabaseBrowserClient();
        const task = state?.tasks.find((t) => t.id === taskId);
        const { error: commentErr } = await supabase.from("task_comments").insert({
          task_id: taskId,
          author_id: state?.currentUserId || null,
          body,
        });
        if (commentErr) {
          toast({ title: "Comment failed", description: commentErr.message, variant: "error" });
          return;
        }
        if (task) {
          await supabase.from("task_activity").insert({
            board_id: task.boardId,
            task_id: task.id,
            actor_id: state?.currentUserId || null,
            action: "comment_added",
            summary: `Commented on "${task.title}"`,
          });
          if (task.ownerId && task.ownerId !== state?.currentUserId) {
            await supabase.from("notifications").insert({
              recipient_id: task.ownerId,
              actor_id: state?.currentUserId || null,
              task_id: task.id,
              board_id: task.boardId,
              kind: "comment",
              title: `New comment on "${task.title}"`,
              body: body.slice(0, 100),
            });
          }
        }
        await refreshState();
      } else {
        await mutateLocal({ type: "create_comment", payload: { taskId, body } });
      }
      toast({ title: "Comment posted", variant: "success" });
    },
    [supabaseMode, state?.tasks, state?.currentUserId, mutateLocal, refreshState, toast],
  );

  const uploadAttachment = useCallback(
    async (taskId: string, file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("taskId", taskId);
      const res = await fetch("/api/uploads", {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        toast({
          title: "Upload failed",
          description: data.error ?? "Unable to attach file",
          variant: "error",
        });
        return;
      }
      await refreshState();
      toast({ title: `Attached "${file.name}"`, variant: "success" });
    },
    [refreshState, toast],
  );

  const deleteAttachment = useCallback(
    async (id: string) => {
      if (supabaseMode) {
        const supabase = createSupabaseBrowserClient();
        await supabase.from("task_attachments").delete().eq("id", id);
        await refreshState();
      } else {
        await mutateLocal({ type: "delete_attachment", payload: { id } });
      }
      toast({ title: "Attachment removed", variant: "info" });
    },
    [supabaseMode, mutateLocal, refreshState, toast],
  );

  const toggleAutomation = useCallback(
    async (id: string, isEnabled: boolean) => {
      if (supabaseMode) {
        const supabase = createSupabaseBrowserClient();
        await supabase
          .from("board_automations")
          .update({ is_enabled: isEnabled })
          .eq("id", id);
        await refreshState();
      } else {
        await mutateLocal({ type: "toggle_automation", payload: { id, isEnabled } });
      }
      toast({
        title: isEnabled ? "Automation enabled" : "Automation paused",
        variant: "success",
      });
    },
    [supabaseMode, mutateLocal, refreshState, toast],
  );

  const createAutomation = useCallback(
    async (input: {
      boardId: string;
      name: string;
      triggerType: BoardAutomation["triggerType"];
      triggerStatus?: TaskStatus;
      actionType: BoardAutomation["actionType"];
      targetGroupTitle?: string;
    }) => {
      if (supabaseMode) {
        const supabase = createSupabaseBrowserClient();
        await supabase.from("board_automations").insert({
          board_id: input.boardId,
          name: input.name,
          trigger_type: input.triggerType,
          trigger_status: input.triggerStatus ?? null,
          action_type: input.actionType,
          target_group_title: input.targetGroupTitle ?? null,
          is_enabled: true,
        });
        await refreshState();
      } else {
        await mutateLocal({ type: "create_automation", payload: input });
      }
      toast({ title: "Automation rule created", variant: "success" });
    },
    [supabaseMode, mutateLocal, refreshState, toast],
  );

  const markNotificationRead = useCallback(
    async (input: { id?: string; all?: boolean }) => {
      if (supabaseMode) {
        const supabase = createSupabaseBrowserClient();
        if (input.all) {
          await supabase
            .from("notifications")
            .update({ is_read: true })
            .eq("recipient_id", state?.currentUserId ?? "");
        } else if (input.id) {
          await supabase
            .from("notifications")
            .update({ is_read: true })
            .eq("id", input.id);
        }
        await refreshState();
        return;
      }
      await mutateLocal({ type: "mark_notification_read", payload: input });
    },
    [supabaseMode, state?.currentUserId, mutateLocal, refreshState],
  );

  const inviteMember = useCallback(
    async (input: {
      fullName: string;
      email: string;
      department: string;
      designation: string;
      role: UserRole;
    }) => {
      if (supabaseMode) {
        const supabase = createSupabaseBrowserClient();
        await supabase.from("team_invitations").insert({
          workspace_id: state?.workspace.id,
          full_name: input.fullName,
          email: input.email,
          department: input.department,
          designation: input.designation,
          role: input.role,
          invited_by: state?.currentUserId || null,
        });
        await refreshState();
      } else {
        await mutateLocal({ type: "invite_member", payload: input });
      }
      toast({ title: `Invitation queued for ${input.email}`, variant: "success" });
    },
    [supabaseMode, state?.workspace.id, state?.currentUserId, mutateLocal, refreshState, toast],
  );

  const updateMember = useCallback(
    async (input: {
      id: string;
      role?: UserRole;
      department?: string;
      designation?: string;
      isActive?: boolean;
    }) => {
      if (supabaseMode) {
        const supabase = createSupabaseBrowserClient();
        const updates: Record<string, unknown> = {};
        if (input.role !== undefined) updates.role = input.role;
        if (input.department !== undefined) updates.department = input.department;
        if (input.designation !== undefined) updates.designation = input.designation;
        if (input.isActive !== undefined) updates.is_active = input.isActive;
        await supabase.from("profiles").update(updates).eq("id", input.id);
        await refreshState();
      } else {
        await mutateLocal({ type: "update_member", payload: input });
      }
      toast({ title: "Team member updated", variant: "success" });
    },
    [supabaseMode, mutateLocal, refreshState, toast],
  );

  const addWidget = useCallback(
    async (input: {
      widgetType: DashboardWidgetType;
      title: string;
      boardId?: string | null;
    }) => {
      if (supabaseMode) {
        const supabase = createSupabaseBrowserClient();
        await supabase.from("dashboard_widgets").insert({
          workspace_id: state?.workspace.id,
          board_id: input.boardId ?? null,
          widget_type: input.widgetType,
          title: input.title,
          span: input.widgetType.startsWith("kpi_") ? 1 : 2,
          position: state?.widgets.length ?? 0,
        });
        await refreshState();
      } else {
        await mutateLocal({ type: "add_widget", payload: input });
      }
      toast({ title: `Widget "${input.title}" added`, variant: "success" });
    },
    [supabaseMode, state?.workspace.id, state?.widgets, mutateLocal, refreshState, toast],
  );

  const removeWidget = useCallback(
    async (id: string) => {
      if (supabaseMode) {
        const supabase = createSupabaseBrowserClient();
        await supabase.from("dashboard_widgets").delete().eq("id", id);
        await refreshState();
      } else {
        await mutateLocal({ type: "remove_widget", payload: { id } });
      }
      toast({ title: "Widget removed", variant: "info" });
    },
    [supabaseMode, mutateLocal, refreshState, toast],
  );

  const createMeeting = useCallback(
    async (input: {
      title: string;
      boardId?: string | null;
      durationMinutes: number;
      participants: string[];
      summary: string;
      actionItems: string[];
    }) => {
      if (supabaseMode) {
        const supabase = createSupabaseBrowserClient();
        await supabase.from("meeting_recordings").insert({
          workspace_id: state?.workspace.id,
          board_id: input.boardId ?? null,
          title: input.title,
          duration_minutes: input.durationMinutes,
          participants: input.participants,
          summary: input.summary,
          action_items: input.actionItems,
        });
        await refreshState();
      } else {
        await mutateLocal({ type: "create_meeting", payload: input });
      }
      toast({ title: "Meeting note saved", variant: "success" });
    },
    [supabaseMode, state?.workspace.id, mutateLocal, refreshState, toast],
  );

  const createKnowledge = useCallback(
    async (input: { title: string; category: string; content: string }) => {
      if (supabaseMode) {
        const supabase = createSupabaseBrowserClient();
        await supabase.from("knowledge_files").insert({
          workspace_id: state?.workspace.id,
          title: input.title,
          category: input.category,
          content: input.content,
          author_id: state?.currentUserId || null,
        });
        await refreshState();
      } else {
        await mutateLocal({ type: "create_knowledge", payload: input });
      }
      toast({ title: "Knowledge document saved", variant: "success" });
    },
    [supabaseMode, state?.workspace.id, state?.currentUserId, mutateLocal, refreshState, toast],
  );

  const switchUser = useCallback(
    async (userId: string) => {
      if (supabaseMode) return;
      await mutateLocal({ type: "switch_user", payload: { userId } });
      toast({ title: "Switched active team profile", variant: "info" });
    },
    [supabaseMode, mutateLocal, toast],
  );

  const currentUser = useMemo(() => {
    if (!state) return null;
    return (
      state.profiles.find((p) => p.id === state.currentUserId) ??
      state.profiles[0] ??
      null
    );
  }, [state]);

  const unreadNotificationsCount = useMemo(() => {
    if (!state) return 0;
    return state.notifications.filter(
      (n) => !n.isRead && (!currentUser || n.recipientId === currentUser.id),
    ).length;
  }, [state, currentUser]);

  const value: WorkspaceContextValue = {
    state,
    loading,
    error,
    currentUser,
    unreadNotificationsCount,
    isAiPanelOpen,
    setAiPanelOpen,
    aiInitialPrompt,
    openAiWithPrompt,
    refreshState,
    createBoard,
    updateBoard,
    deleteBoard,
    createGroup,
    updateGroup,
    deleteGroup,
    createTask,
    updateTask,
    deleteTask,
    createComment,
    uploadAttachment,
    deleteAttachment,
    toggleAutomation,
    createAutomation,
    markNotificationRead,
    inviteMember,
    updateMember,
    addWidget,
    removeWidget,
    createMeeting,
    createKnowledge,
    switchUser,
  };

  return (
    <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
  );
}

export function useWorkspaceStore() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspaceStore must be used inside WorkspaceProvider");
  }
  return ctx;
}
