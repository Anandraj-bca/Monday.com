"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { fetchSupabaseWorkspaceState } from "@/lib/services/supabase-workspace-service";
import type {
  AccountStatus,
  BoardAutomation,
  BoardColumnKey,
  BoardViewMode,
  DailyCheckinStatus,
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
  createEmployeeTask: (input: {
    boardId?: string;
    title: string;
    description?: string;
    priority?: TaskPriority;
    dueDate?: string | null;
    file?: File | null;
  }) => Promise<boolean>;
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
  reviewTaskApproval: (input: {
    taskId: string;
    action: "confirm" | "reopen" | "request_changes";
    note?: string;
  }) => Promise<boolean>;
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
  }) => Promise<{
    ok: boolean;
    inviteUrl?: string;
    emailSent?: boolean;
    emailWarning?: string;
    error?: string;
  }>;
  manageInvitation: (input: {
    invitationId: string;
    action: "revoke" | "resend";
  }) => Promise<{
    ok: boolean;
    inviteUrl?: string;
    emailSent?: boolean;
    emailWarning?: string;
    error?: string;
  }>;
  updateMember: (input: {
    id: string;
    fullName?: string;
    email?: string;
    role?: UserRole;
    accountStatus?: AccountStatus;
    department?: string;
    designation?: string;
    isActive?: boolean;
  }) => Promise<boolean>;
  updateSelfProfile: (input: {
    fullName?: string;
    designation?: string;
  }) => Promise<boolean>;
  submitDailyCheckin: (input: {
    status: DailyCheckinStatus;
    note?: string;
    checkinDate?: string;
  }) => Promise<boolean>;
  manageLeaveRecord: (input: {
    employeeId: string;
    leaveDate: string;
    reason?: string;
    status: "approved" | "revoked";
  }) => Promise<boolean>;
  checkMissingCheckins: () => Promise<number>;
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
  createKnowledge: (input: {
    title: string;
    category: string;
    content: string;
  }) => Promise<void>;
  signOut: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<WorkspaceState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAiPanelOpen, setAiPanelOpen] = useState(false);
  const [aiInitialPrompt, setAiInitialPrompt] = useState<string | null>(null);
  const { toast } = useToast();

  const refreshState = useCallback(async () => {
    try {
      const next = await fetchSupabaseWorkspaceState();
      setState(next);
      setError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load workspace";
      if (msg === "UNAUTHENTICATED") {
        window.location.assign("/login");
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void refreshState();
    }, 0);
    return () => clearTimeout(id);
  }, [refreshState]);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel("vimi-workspace-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks" }, () => {
        void refreshState();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "task_groups" }, () => {
        void refreshState();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "boards" }, () => {
        void refreshState();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "task_comments" }, () => {
        void refreshState();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications" }, () => {
        void refreshState();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "daily_checkins" }, () => {
        void refreshState();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "leave_records" }, () => {
        void refreshState();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => {
        void refreshState();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "team_invitations" }, () => {
        void refreshState();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [refreshState]);

  const openAiWithPrompt = useCallback((prompt: string) => {
    setAiInitialPrompt(prompt);
    setAiPanelOpen(true);
  }, []);

  const createBoard = useCallback(
    async (input: { name: string; description?: string; color?: string }) => {
      const res = await fetch("/api/boards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = (await res.json().catch(() => ({}))) as {
        board?: { id: string };
        error?: string;
      };
      if (!res.ok) {
        toast({
          title: "Cannot create board",
          description: data.error ?? "Administrator permission required.",
          variant: "error",
        });
        return null;
      }
      await refreshState();
      toast({ title: `Board "${input.name}" created`, variant: "success" });
      return data.board?.id ?? null;
    },
    [refreshState, toast],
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
      const res = await fetch("/api/boards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast({
          title: "Board update failed",
          description: data.error ?? "Permission denied.",
          variant: "error",
        });
        return;
      }
      await refreshState();
    },
    [refreshState, toast],
  );

  const deleteBoard = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/boards?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast({
          title: "Cannot delete board",
          description: data.error ?? "Only administrators can delete boards.",
          variant: "error",
        });
        return;
      }
      await refreshState();
      toast({ title: "Board deleted", variant: "info" });
    },
    [refreshState, toast],
  );

  const createGroup = useCallback(
    async (input: { boardId: string; title: string; color?: string }) => {
      const supabase = createSupabaseBrowserClient();
      const { error: err } = await supabase.from("task_groups").insert({
        board_id: input.boardId,
        title: input.title,
        color: input.color ?? "#0073ea",
        position: state?.groups.filter((g) => g.boardId === input.boardId).length ?? 0,
      });
      if (err) {
        toast({ title: "Group creation failed", description: err.message, variant: "error" });
        return;
      }
      await refreshState();
      toast({ title: `Group "${input.title}" created`, variant: "success" });
    },
    [state?.groups, refreshState, toast],
  );

  const updateGroup = useCallback(
    async (input: {
      id: string;
      title?: string;
      color?: string;
      isCollapsed?: boolean;
      position?: number;
    }) => {
      const supabase = createSupabaseBrowserClient();
      const updates: Record<string, unknown> = {};
      if (input.title !== undefined) updates.title = input.title;
      if (input.color !== undefined) updates.color = input.color;
      if (input.isCollapsed !== undefined) updates.is_collapsed = input.isCollapsed;
      if (input.position !== undefined) updates.position = input.position;
      const { error: err } = await supabase
        .from("task_groups")
        .update(updates)
        .eq("id", input.id);
      if (err) {
        toast({ title: "Group update failed", description: err.message, variant: "error" });
        return;
      }
      await refreshState();
    },
    [refreshState, toast],
  );

  const deleteGroup = useCallback(
    async (id: string) => {
      const supabase = createSupabaseBrowserClient();
      const { error: err } = await supabase.from("task_groups").delete().eq("id", id);
      if (err) {
        toast({ title: "Cannot delete group", description: err.message, variant: "error" });
        return;
      }
      await refreshState();
      toast({ title: "Group deleted", variant: "info" });
    },
    [refreshState, toast],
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
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast({
          title: "Cannot create task",
          description: data.error ?? "Permission denied.",
          variant: "error",
        });
        return;
      }
      await refreshState();
      toast({ title: `Task "${input.title}" created`, variant: "success" });
    },
    [refreshState, toast],
  );

  const createEmployeeTask = useCallback(
    async (input: {
      boardId?: string;
      title: string;
      description?: string;
      priority?: TaskPriority;
      dueDate?: string | null;
      file?: File | null;
    }) => {
      const res = await fetch("/api/employee/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          boardId: input.boardId,
          title: input.title,
          description: input.description ?? "",
          priority: input.priority ?? "medium",
          dueDate: input.dueDate ?? null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        task?: { id: string };
        error?: string;
      };
      if (!res.ok || !data.task) {
        toast({
          title: "Could not create task",
          description: data.error ?? "Unable to create task.",
          variant: "error",
        });
        return false;
      }
      if (input.file) {
        const fd = new FormData();
        fd.append("file", input.file);
        fd.append("taskId", data.task.id);
        await fetch("/api/uploads", { method: "POST", body: fd });
      }
      await refreshState();
      toast({ title: `Task "${input.title}" created and assigned to you`, variant: "success" });
      return true;
    },
    [refreshState, toast],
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
      const res = await fetch("/api/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast({
          title: "Task update blocked",
          description: data.error ?? "You do not have permission for this change.",
          variant: "error",
        });
        return;
      }
      await refreshState();
    },
    [refreshState, toast],
  );

  const deleteTask = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/tasks?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast({
          title: "Cannot delete task",
          description: data.error ?? "Only administrators can permanently delete tasks.",
          variant: "error",
        });
        return;
      }
      await refreshState();
      toast({ title: "Task deleted", variant: "info" });
    },
    [refreshState, toast],
  );

  const reviewTaskApproval = useCallback(
    async (input: {
      taskId: string;
      action: "confirm" | "reopen" | "request_changes";
      note?: string;
    }) => {
      const res = await fetch("/api/admin/tasks/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast({
          title: "Review action failed",
          description: data.error ?? "Administrator permission required.",
          variant: "error",
        });
        return false;
      }
      await refreshState();
      toast({
        title:
          input.action === "confirm"
            ? "Task completion confirmed"
            : input.action === "reopen"
              ? "Task reopened"
              : "Changes requested",
        variant: "success",
      });
      return true;
    },
    [refreshState, toast],
  );

  const createComment = useCallback(
    async (taskId: string, body: string) => {
      const supabase = createSupabaseBrowserClient();
      const task = state?.tasks.find((t) => t.id === taskId);
      const { error: err } = await supabase.from("task_comments").insert({
        task_id: taskId,
        author_id: state?.currentUserId || null,
        body,
      });
      if (err) {
        toast({ title: "Comment failed", description: err.message, variant: "error" });
        return;
      }
      if (task) {
        await supabase.from("task_activity").insert({
          board_id: task.boardId,
          task_id: task.id,
          actor_id: state?.currentUserId || null,
          action: "comment_added",
          entity_type: "comment",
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
            body: body.slice(0, 120),
          });
        }
      }
      await refreshState();
      toast({ title: "Comment posted", variant: "success" });
    },
    [state?.tasks, state?.currentUserId, refreshState, toast],
  );

  const uploadAttachment = useCallback(
    async (taskId: string, file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("taskId", taskId);
      const res = await fetch("/api/uploads", { method: "POST", body: formData });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast({
          title: "Upload failed",
          description: data.error ?? "Unable to upload file",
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
      const supabase = createSupabaseBrowserClient();
      const { error: err } = await supabase.from("task_attachments").delete().eq("id", id);
      if (err) {
        toast({ title: "Remove failed", description: err.message, variant: "error" });
        return;
      }
      await refreshState();
      toast({ title: "Attachment removed", variant: "info" });
    },
    [refreshState, toast],
  );

  const toggleAutomation = useCallback(
    async (id: string, isEnabled: boolean) => {
      const supabase = createSupabaseBrowserClient();
      const { error: err } = await supabase
        .from("board_automations")
        .update({ is_enabled: isEnabled })
        .eq("id", id);
      if (err) {
        toast({ title: "Automation update failed", description: err.message, variant: "error" });
        return;
      }
      await refreshState();
      toast({
        title: isEnabled ? "Automation enabled" : "Automation paused",
        variant: "info",
      });
    },
    [refreshState, toast],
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
      const supabase = createSupabaseBrowserClient();
      const { error: err } = await supabase.from("board_automations").insert({
        board_id: input.boardId,
        name: input.name,
        trigger_type: input.triggerType,
        trigger_status: input.triggerStatus ?? null,
        action_type: input.actionType,
        target_group_title: input.targetGroupTitle ?? null,
        is_enabled: true,
      });
      if (err) {
        toast({ title: "Automation creation failed", description: err.message, variant: "error" });
        return;
      }
      await refreshState();
      toast({ title: "Automation rule created", variant: "success" });
    },
    [refreshState, toast],
  );

  const markNotificationRead = useCallback(
    async (input: { id?: string; all?: boolean }) => {
      const supabase = createSupabaseBrowserClient();
      if (input.all) {
        await supabase
          .from("notifications")
          .update({ is_read: true })
          .eq("recipient_id", state?.currentUserId ?? "");
      } else if (input.id) {
        await supabase.from("notifications").update({ is_read: true }).eq("id", input.id);
      }
      await refreshState();
    },
    [state?.currentUserId, refreshState],
  );

  const inviteMember = useCallback(
    async (input: {
      fullName: string;
      email: string;
      department: string;
      designation: string;
      role: UserRole;
    }) => {
      const res = await fetch("/api/admin/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = (await res.json().catch(() => ({}))) as {
        acceptUrl?: string;
        inviteUrl?: string;
        emailSent?: boolean;
        emailWarning?: string;
        error?: string;
      };
      if (!res.ok) {
        toast({
          title: "Invitation rejected",
          description: data.error ?? "Unable to send invitation.",
          variant: "error",
        });
        return { ok: false, error: data.error };
      }
      await refreshState();
      if (data.emailSent === false) {
        toast({
          title: `Invitation created, but email failed for ${input.email}`,
          description:
            data.emailWarning ?? "Copy and share the direct activation link instead.",
          variant: "error",
        });
      } else {
        toast({
          title: `Invitation sent to ${input.email}`,
          description: "Share the activation link or check inbox delivery.",
          variant: "success",
        });
      }
      return {
        ok: true,
        inviteUrl: data.acceptUrl ?? data.inviteUrl,
        emailSent: data.emailSent,
        emailWarning: data.emailWarning,
      };
    },
    [refreshState, toast],
  );

  const manageInvitation = useCallback(
    async (input: { invitationId: string; action: "revoke" | "resend" }) => {
      const res = await fetch("/api/admin/invite", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: input.invitationId,
          action: input.action,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        acceptUrl?: string;
        inviteUrl?: string;
        emailSent?: boolean;
        emailWarning?: string;
        error?: string;
      };
      if (!res.ok) {
        toast({
          title: "Invitation update failed",
          description: data.error ?? "Permission denied.",
          variant: "error",
        });
        return { ok: false, error: data.error };
      }
      await refreshState();
      if (input.action === "revoke") {
        toast({ title: "Invitation revoked", variant: "info" });
      } else if (data.emailSent === false) {
        toast({
          title: "New link generated, but email failed",
          description: data.emailWarning ?? "Use Copy Invitation Link to share it.",
          variant: "error",
        });
      } else {
        toast({
          title: "Invitation resent with a fresh link",
          description: "Previous link is now replaced by the new link.",
          variant: "success",
        });
      }
      return {
        ok: true,
        inviteUrl: data.acceptUrl ?? data.inviteUrl,
        emailSent: data.emailSent,
        emailWarning: data.emailWarning,
      };
    },
    [refreshState, toast],
  );

  const updateMember = useCallback(
    async (input: {
      id: string;
      fullName?: string;
      email?: string;
      role?: UserRole;
      accountStatus?: AccountStatus;
      department?: string;
      designation?: string;
      isActive?: boolean;
    }) => {
      const accountStatus: AccountStatus | undefined =
        input.accountStatus ??
        (input.isActive !== undefined
          ? input.isActive
            ? "active"
            : "inactive"
          : undefined);

      const res = await fetch("/api/admin/employees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: input.id,
          fullName: input.fullName,
          email: input.email,
          role: input.role,
          accountStatus,
          department: input.department,
          designation: input.designation,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast({
          title: "Employee update blocked",
          description: data.error ?? "Unable to update employee.",
          variant: "error",
        });
        return false;
      }
      await refreshState();
      toast({ title: "Employee record updated", variant: "success" });
      return true;
    },
    [refreshState, toast],
  );

  const updateSelfProfile = useCallback(
    async (input: { fullName?: string; designation?: string }) => {
      const res = await fetch("/api/profile/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast({
          title: "Profile update failed",
          description: data.error ?? "Unable to update profile.",
          variant: "error",
        });
        return false;
      }
      await refreshState();
      toast({ title: "Profile updated", variant: "success" });
      return true;
    },
    [refreshState, toast],
  );

  const submitDailyCheckin = useCallback(
    async (input: {
      status: DailyCheckinStatus;
      note?: string;
      checkinDate?: string;
    }) => {
      const res = await fetch("/api/checkins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast({
          title: "Check-in rejected",
          description: data.error ?? "Unable to submit daily check-in.",
          variant: "error",
        });
        return false;
      }
      await refreshState();
      toast({ title: "Daily work check-in submitted", variant: "success" });
      return true;
    },
    [refreshState, toast],
  );

  const manageLeaveRecord = useCallback(
    async (input: {
      employeeId: string;
      leaveDate: string;
      reason?: string;
      status: "approved" | "revoked";
    }) => {
      const res = await fetch("/api/admin/leave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast({
          title: "Leave update failed",
          description: data.error ?? "Unable to update leave record.",
          variant: "error",
        });
        return false;
      }
      await refreshState();
      toast({
        title: input.status === "approved" ? "Approved leave recorded" : "Leave revoked",
        variant: "success",
      });
      return true;
    },
    [refreshState, toast],
  );

  const checkMissingCheckins = useCallback(async () => {
    const res = await fetch("/api/admin/checkins/remind", { method: "POST" });
    const data = (await res.json().catch(() => ({}))) as {
      missingCount?: number;
      error?: string;
    };
    if (!res.ok) {
      toast({
        title: "Check-in audit failed",
        description: data.error ?? "Unable to run check-in verification.",
        variant: "error",
      });
      return 0;
    }
    await refreshState();
    const count = data.missingCount ?? 0;
    toast({
      title:
        count === 0
          ? "All expected active employees have checked in"
          : `${count} employee(s) missing daily check-in — admins notified`,
      variant: count === 0 ? "success" : "info",
    });
    return count;
  }, [refreshState, toast]);

  const addWidget = useCallback(
    async (input: {
      widgetType: DashboardWidgetType;
      title: string;
      boardId?: string | null;
    }) => {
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
      toast({ title: `Widget "${input.title}" added`, variant: "success" });
    },
    [state?.workspace.id, state?.widgets, refreshState, toast],
  );

  const removeWidget = useCallback(
    async (id: string) => {
      const supabase = createSupabaseBrowserClient();
      await supabase.from("dashboard_widgets").delete().eq("id", id);
      await refreshState();
      toast({ title: "Widget removed", variant: "info" });
    },
    [refreshState, toast],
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
      toast({ title: "Meeting note saved", variant: "success" });
    },
    [state?.workspace.id, refreshState, toast],
  );

  const createKnowledge = useCallback(
    async (input: { title: string; category: string; content: string }) => {
      const supabase = createSupabaseBrowserClient();
      await supabase.from("knowledge_files").insert({
        workspace_id: state?.workspace.id,
        title: input.title,
        category: input.category,
        content: input.content,
        author_id: state?.currentUserId || null,
      });
      await refreshState();
      toast({ title: "Knowledge document saved", variant: "success" });
    },
    [state?.workspace.id, state?.currentUserId, refreshState, toast],
  );

  const signOut = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.assign("/login");
  }, []);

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
    createEmployeeTask,
    updateTask,
    deleteTask,
    reviewTaskApproval,
    createComment,
    uploadAttachment,
    deleteAttachment,
    toggleAutomation,
    createAutomation,
    markNotificationRead,
    inviteMember,
    manageInvitation,
    updateMember,
    updateSelfProfile,
    submitDailyCheckin,
    manageLeaveRecord,
    checkMissingCheckins,
    addWidget,
    removeWidget,
    createMeeting,
    createKnowledge,
    signOut,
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
