import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { createInitialWorkspaceState } from "./local-seed";
import type {
  Board,
  BoardAutomation,
  BoardColumnKey,
  BoardViewMode,
  DashboardWidget,
  DashboardWidgetType,
  EmployeeProfile,
  KnowledgeFile,
  MeetingRecording,
  TaskGroup,
  TaskItem,
  TaskPriority,
  TaskStatus,
  UserRole,
  WorkspaceState,
} from "@/types/domain";
import { STATUS_MAP } from "@/config/statuses";

const DATA_DIR = join(process.cwd(), ".vimi-data");
const DB_PATH = join(DATA_DIR, "workspace.json");
const UPLOADS_DIR = join(DATA_DIR, "uploads");

let writeQueue: Promise<unknown> = Promise.resolve();

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.catch(() => undefined);
  return next;
}

export async function readLocalWorkspaceState(): Promise<WorkspaceState> {
  await mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await readFile(DB_PATH, "utf8");
    const parsed = JSON.parse(raw) as WorkspaceState;
    return { ...parsed, persistenceMode: "local-store" };
  } catch {
    const initial = createInitialWorkspaceState();
    await writeFile(DB_PATH, JSON.stringify(initial, null, 2), "utf8");
    return initial;
  }
}

export async function writeLocalWorkspaceState(
  state: WorkspaceState,
): Promise<WorkspaceState> {
  await mkdir(DATA_DIR, { recursive: true });
  const normalized: WorkspaceState = { ...state, persistenceMode: "local-store" };
  await writeFile(DB_PATH, JSON.stringify(normalized, null, 2), "utf8");
  return normalized;
}

export function getLocalUploadsDir(): string {
  return UPLOADS_DIR;
}

export type LocalMutationAction =
  | {
      type: "create_board";
      payload: { name: string; description?: string; color?: string };
    }
  | {
      type: "update_board";
      payload: {
        id: string;
        name?: string;
        description?: string;
        isFavorite?: boolean;
        activeView?: BoardViewMode;
        visibleColumns?: BoardColumnKey[];
      };
    }
  | { type: "delete_board"; payload: { id: string } }
  | {
      type: "create_group";
      payload: { boardId: string; title: string; color?: string };
    }
  | {
      type: "update_group";
      payload: {
        id: string;
        title?: string;
        color?: string;
        isCollapsed?: boolean;
        position?: number;
      };
    }
  | { type: "delete_group"; payload: { id: string } }
  | {
      type: "create_task";
      payload: {
        boardId: string;
        groupId: string;
        title: string;
        description?: string;
        ownerId?: string | null;
        assigneeIds?: string[];
        status?: TaskStatus;
        priority?: TaskPriority;
        dueDate?: string | null;
      };
    }
  | {
      type: "update_task";
      payload: {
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
      };
    }
  | { type: "delete_task"; payload: { id: string } }
  | { type: "create_comment"; payload: { taskId: string; body: string } }
  | {
      type: "add_attachment";
      payload: {
        taskId: string;
        fileName: string;
        filePath: string;
        mimeType: string;
        sizeBytes: number;
      };
    }
  | { type: "delete_attachment"; payload: { id: string } }
  | {
      type: "toggle_automation";
      payload: { id: string; isEnabled: boolean };
    }
  | {
      type: "create_automation";
      payload: {
        boardId: string;
        name: string;
        triggerType: BoardAutomation["triggerType"];
        triggerStatus?: TaskStatus;
        actionType: BoardAutomation["actionType"];
        targetGroupTitle?: string;
      };
    }
  | { type: "mark_notification_read"; payload: { id?: string; all?: boolean } }
  | {
      type: "invite_member";
      payload: {
        fullName: string;
        email: string;
        department: string;
        designation: string;
        role: UserRole;
      };
    }
  | {
      type: "update_member";
      payload: {
        id: string;
        role?: UserRole;
        department?: string;
        designation?: string;
        isActive?: boolean;
      };
    }
  | {
      type: "add_widget";
      payload: { widgetType: DashboardWidgetType; title: string; boardId?: string | null };
    }
  | { type: "remove_widget"; payload: { id: string } }
  | {
      type: "create_meeting";
      payload: {
        title: string;
        boardId?: string | null;
        durationMinutes: number;
        participants: string[];
        summary: string;
        actionItems: string[];
      };
    }
  | {
      type: "create_knowledge";
      payload: { title: string; category: string; content: string };
    }
  | { type: "switch_user"; payload: { userId: string } };

export async function mutateLocalWorkspace(
  action: LocalMutationAction,
): Promise<WorkspaceState> {
  return enqueue(async () => {
    const state = await readLocalWorkspaceState();
    const now = new Date().toISOString();
    const actor =
      state.profiles.find((p) => p.id === state.currentUserId) ??
      state.profiles[0];

    const recordActivity = (
      boardId: string,
      taskId: string | null,
      act: string,
      summary: string,
      fieldName: string | null = null,
      oldValue: string | null = null,
      newValue: string | null = null,
    ) => {
      state.activities.unshift({
        id: randomUUID(),
        boardId,
        taskId,
        actorId: actor.id,
        action: act,
        fieldName,
        oldValue,
        newValue,
        summary,
        createdAt: now,
      });
    };

    const pushNotification = (
      recipientId: string | null | undefined,
      kind: "assigned" | "updated" | "deadline" | "comment" | "overdue",
      title: string,
      body: string,
      taskId: string | null,
      boardId: string | null,
    ) => {
      if (!recipientId) return;
      state.notifications.unshift({
        id: randomUUID(),
        recipientId,
        actorId: actor.id,
        taskId,
        boardId,
        kind,
        title,
        body,
        isRead: false,
        createdAt: now,
      });
    };

    switch (action.type) {
      case "create_board": {
        const boardId = randomUUID();
        const newBoard: Board = {
          id: boardId,
          workspaceId: state.workspace.id,
          name: action.payload.name,
          description: action.payload.description ?? "",
          color: action.payload.color ?? "#0073ea",
          isFavorite: false,
          activeView: "table",
          visibleColumns: [
            "owner",
            "status",
            "dueDate",
            "lastUpdated",
            "files",
          ],
          createdBy: actor.id,
          position: state.boards.length,
          createdAt: now,
          updatedAt: now,
        };
        state.boards.push(newBoard);
        const defaults: Array<{ title: string; color: string }> = [
          { title: "To-Do", color: "#0073ea" },
          { title: "In Progress", color: "#fdab3d" },
          { title: "Completed", color: "#00c875" },
        ];
        defaults.forEach((g, index) => {
          state.groups.push({
            id: randomUUID(),
            boardId,
            title: g.title,
            color: g.color,
            position: index,
            isCollapsed: false,
          });
        });
        recordActivity(
          boardId,
          null,
          "board_created",
          `${actor.fullName} created board "${newBoard.name}"`,
        );
        break;
      }

      case "update_board": {
        const board = state.boards.find((b) => b.id === action.payload.id);
        if (board) {
          if (action.payload.name !== undefined) board.name = action.payload.name;
          if (action.payload.description !== undefined)
            board.description = action.payload.description;
          if (action.payload.isFavorite !== undefined)
            board.isFavorite = action.payload.isFavorite;
          if (action.payload.activeView !== undefined)
            board.activeView = action.payload.activeView;
          if (action.payload.visibleColumns !== undefined)
            board.visibleColumns = action.payload.visibleColumns;
          board.updatedAt = now;
        }
        break;
      }

      case "delete_board": {
        state.boards = state.boards.filter((b) => b.id !== action.payload.id);
        const removedTaskIds = new Set(
          state.tasks
            .filter((t) => t.boardId === action.payload.id)
            .map((t) => t.id),
        );
        state.groups = state.groups.filter((g) => g.boardId !== action.payload.id);
        state.tasks = state.tasks.filter((t) => t.boardId !== action.payload.id);
        state.comments = state.comments.filter(
          (c) => !removedTaskIds.has(c.taskId),
        );
        state.attachments = state.attachments.filter(
          (a) => !removedTaskIds.has(a.taskId),
        );
        state.activities = state.activities.filter(
          (a) => a.boardId !== action.payload.id,
        );
        state.automations = state.automations.filter(
          (au) => au.boardId !== action.payload.id,
        );
        break;
      }

      case "create_group": {
        const boardGroups = state.groups.filter(
          (g) => g.boardId === action.payload.boardId,
        );
        const group: TaskGroup = {
          id: randomUUID(),
          boardId: action.payload.boardId,
          title: action.payload.title,
          color: action.payload.color ?? "#0073ea",
          position: boardGroups.length,
          isCollapsed: false,
        };
        state.groups.push(group);
        recordActivity(
          action.payload.boardId,
          null,
          "group_created",
          `${actor.fullName} added group "${group.title}"`,
        );
        break;
      }

      case "update_group": {
        const group = state.groups.find((g) => g.id === action.payload.id);
        if (group) {
          if (action.payload.title !== undefined) group.title = action.payload.title;
          if (action.payload.color !== undefined) group.color = action.payload.color;
          if (action.payload.isCollapsed !== undefined)
            group.isCollapsed = action.payload.isCollapsed;
          if (action.payload.position !== undefined)
            group.position = action.payload.position;
        }
        break;
      }

      case "delete_group": {
        const targetIds = new Set(
          state.tasks
            .filter((t) => t.groupId === action.payload.id)
            .map((t) => t.id),
        );
        state.groups = state.groups.filter((g) => g.id !== action.payload.id);
        state.tasks = state.tasks.filter((t) => t.groupId !== action.payload.id);
        state.comments = state.comments.filter((c) => !targetIds.has(c.taskId));
        state.attachments = state.attachments.filter(
          (a) => !targetIds.has(a.taskId),
        );
        break;
      }

      case "create_task": {
        const groupTasks = state.tasks.filter(
          (t) => t.groupId === action.payload.groupId,
        );
        const ownerId = action.payload.ownerId ?? null;
        const assigneeIds =
          action.payload.assigneeIds && action.payload.assigneeIds.length > 0
            ? action.payload.assigneeIds
            : ownerId
              ? [ownerId]
              : [];
        const newTask: TaskItem = {
          id: randomUUID(),
          boardId: action.payload.boardId,
          groupId: action.payload.groupId,
          title: action.payload.title,
          description: action.payload.description ?? "",
          ownerId,
          assigneeIds,
          status: action.payload.status ?? "not_started",
          priority: action.payload.priority ?? "medium",
          dueDate: action.payload.dueDate ?? null,
          position: groupTasks.length,
          createdBy: actor.id,
          updatedBy: actor.id,
          createdAt: now,
          updatedAt: now,
        };
        state.tasks.push(newTask);
        recordActivity(
          newTask.boardId,
          newTask.id,
          "task_created",
          `${actor.fullName} created task "${newTask.title}"`,
        );
        if (ownerId && ownerId !== actor.id) {
          pushNotification(
            ownerId,
            "assigned",
            `Assigned to "${newTask.title}"`,
            `${actor.fullName} assigned you to this task.`,
            newTask.id,
            newTask.boardId,
          );
        }
        break;
      }

      case "update_task": {
        const task = state.tasks.find((t) => t.id === action.payload.id);
        if (!task) break;
        const prevStatus = task.status;
        const prevOwner = task.ownerId;
        const prevGroup = task.groupId;

        if (action.payload.title !== undefined && action.payload.title !== task.title) {
          recordActivity(
            task.boardId,
            task.id,
            "title_updated",
            `${actor.fullName} renamed "${task.title}" to "${action.payload.title}"`,
            "title",
            task.title,
            action.payload.title,
          );
          task.title = action.payload.title;
        }
        if (action.payload.description !== undefined) {
          task.description = action.payload.description;
        }
        if (action.payload.ownerId !== undefined && action.payload.ownerId !== prevOwner) {
          const nextOwner = action.payload.ownerId;
          task.ownerId = nextOwner;
          if (nextOwner && !task.assigneeIds.includes(nextOwner)) {
            task.assigneeIds = [nextOwner, ...task.assigneeIds];
          }
          const ownerName =
            state.profiles.find((p) => p.id === nextOwner)?.fullName ?? "Unassigned";
          recordActivity(
            task.boardId,
            task.id,
            "owner_updated",
            `${actor.fullName} assigned "${task.title}" to ${ownerName}`,
            "ownerId",
            prevOwner,
            nextOwner,
          );
          if (nextOwner && nextOwner !== actor.id) {
            pushNotification(
              nextOwner,
              "assigned",
              `Assigned to "${task.title}"`,
              `${actor.fullName} assigned you as task owner.`,
              task.id,
              task.boardId,
            );
          }
        }
        if (action.payload.assigneeIds !== undefined) {
          task.assigneeIds = action.payload.assigneeIds;
          if (!task.ownerId && action.payload.assigneeIds[0]) {
            task.ownerId = action.payload.assigneeIds[0];
          }
        }
        if (action.payload.status !== undefined && action.payload.status !== prevStatus) {
          task.status = action.payload.status;
          recordActivity(
            task.boardId,
            task.id,
            "status_updated",
            `${actor.fullName} changed status of "${task.title}" to ${STATUS_MAP[action.payload.status].label}`,
            "status",
            prevStatus,
            action.payload.status,
          );
          pushNotification(
            task.ownerId,
            "updated",
            `Status updated on "${task.title}"`,
            `${actor.fullName} set status to ${STATUS_MAP[action.payload.status].label}.`,
            task.id,
            task.boardId,
          );

          // Execute enabled board automations
          const matchingAutos = state.automations.filter(
            (au) =>
              au.boardId === task.boardId &&
              au.isEnabled &&
              au.triggerType === "status_changed" &&
              au.triggerStatus === action.payload.status,
          );
          for (const auto of matchingAutos) {
            if (auto.actionType === "move_to_group" && auto.targetGroupTitle) {
              const targetGroup = state.groups.find(
                (g) =>
                  g.boardId === task.boardId &&
                  g.title.toLowerCase() === auto.targetGroupTitle!.toLowerCase(),
              );
              if (targetGroup && targetGroup.id !== task.groupId) {
                task.groupId = targetGroup.id;
                recordActivity(
                  task.boardId,
                  task.id,
                  "automation_moved",
                  `Automation moved "${task.title}" to "${targetGroup.title}"`,
                );
              }
            } else if (auto.actionType === "notify_owner" && task.ownerId) {
              pushNotification(
                task.ownerId,
                "updated",
                `Automation alert: "${task.title}"`,
                `Task reached status ${STATUS_MAP[task.status].label}.`,
                task.id,
                task.boardId,
              );
            }
          }
        }
        if (action.payload.priority !== undefined && action.payload.priority !== task.priority) {
          recordActivity(
            task.boardId,
            task.id,
            "priority_updated",
            `${actor.fullName} set priority of "${task.title}" to ${action.payload.priority}`,
            "priority",
            task.priority,
            action.payload.priority,
          );
          task.priority = action.payload.priority;
        }
        if (action.payload.dueDate !== undefined && action.payload.dueDate !== task.dueDate) {
          recordActivity(
            task.boardId,
            task.id,
            "due_date_updated",
            `${actor.fullName} updated due date of "${task.title}"`,
            "dueDate",
            task.dueDate,
            action.payload.dueDate,
          );
          task.dueDate = action.payload.dueDate;
        }
        if (action.payload.groupId !== undefined && action.payload.groupId !== prevGroup) {
          task.groupId = action.payload.groupId;
          const nextGroup = state.groups.find((g) => g.id === action.payload.groupId);
          recordActivity(
            task.boardId,
            task.id,
            "group_moved",
            `${actor.fullName} moved "${task.title}" to "${nextGroup?.title ?? "group"}"`,
          );
        }
        if (action.payload.position !== undefined) {
          task.position = action.payload.position;
        }
        task.updatedBy = actor.id;
        task.updatedAt = now;
        break;
      }

      case "delete_task": {
        const target = state.tasks.find((t) => t.id === action.payload.id);
        state.tasks = state.tasks.filter((t) => t.id !== action.payload.id);
        state.comments = state.comments.filter((c) => c.taskId !== action.payload.id);
        state.attachments = state.attachments.filter(
          (a) => a.taskId !== action.payload.id,
        );
        if (target) {
          recordActivity(
            target.boardId,
            null,
            "task_deleted",
            `${actor.fullName} deleted task "${target.title}"`,
          );
        }
        break;
      }

      case "create_comment": {
        const task = state.tasks.find((t) => t.id === action.payload.taskId);
        if (!task) break;
        state.comments.push({
          id: randomUUID(),
          taskId: task.id,
          authorId: actor.id,
          body: action.payload.body,
          createdAt: now,
        });
        task.updatedAt = now;
        recordActivity(
          task.boardId,
          task.id,
          "comment_added",
          `${actor.fullName} commented on "${task.title}"`,
        );
        if (task.ownerId && task.ownerId !== actor.id) {
          pushNotification(
            task.ownerId,
            "comment",
            `New comment on "${task.title}"`,
            `${actor.fullName}: ${action.payload.body.slice(0, 80)}`,
            task.id,
            task.boardId,
          );
        }
        break;
      }

      case "add_attachment": {
        const task = state.tasks.find((t) => t.id === action.payload.taskId);
        if (!task) break;
        state.attachments.push({
          id: randomUUID(),
          taskId: task.id,
          fileName: action.payload.fileName,
          filePath: action.payload.filePath,
          mimeType: action.payload.mimeType,
          sizeBytes: action.payload.sizeBytes,
          uploadedBy: actor.id,
          createdAt: now,
        });
        task.updatedAt = now;
        recordActivity(
          task.boardId,
          task.id,
          "file_uploaded",
          `${actor.fullName} attached "${action.payload.fileName}"`,
        );
        break;
      }

      case "delete_attachment": {
        state.attachments = state.attachments.filter(
          (a) => a.id !== action.payload.id,
        );
        break;
      }

      case "toggle_automation": {
        const auto = state.automations.find((a) => a.id === action.payload.id);
        if (auto) auto.isEnabled = action.payload.isEnabled;
        break;
      }

      case "create_automation": {
        state.automations.push({
          id: randomUUID(),
          boardId: action.payload.boardId,
          name: action.payload.name,
          triggerType: action.payload.triggerType,
          triggerStatus: action.payload.triggerStatus,
          actionType: action.payload.actionType,
          targetGroupTitle: action.payload.targetGroupTitle,
          isEnabled: true,
          createdAt: now,
        });
        break;
      }

      case "mark_notification_read": {
        if (action.payload.all) {
          state.notifications.forEach((n) => {
            n.isRead = true;
          });
        } else if (action.payload.id) {
          const item = state.notifications.find((n) => n.id === action.payload.id);
          if (item) item.isRead = true;
        }
        break;
      }

      case "invite_member": {
        const colors = ["#0073ea", "#00c875", "#fdab3d", "#9d50dd", "#df2f4a"];
        const color = colors[state.profiles.length % colors.length];
        const exists = state.profiles.some(
          (p) => p.email.toLowerCase() === action.payload.email.toLowerCase(),
        );
        if (!exists) {
          const newProfile: EmployeeProfile = {
            id: randomUUID(),
            fullName: action.payload.fullName,
            email: action.payload.email,
            avatarUrl: null,
            avatarColor: color,
            department: action.payload.department,
            designation: action.payload.designation,
            role: action.payload.role,
            isActive: true,
            createdAt: now,
          };
          state.profiles.push(newProfile);
        }
        state.invitations.unshift({
          id: randomUUID(),
          workspaceId: state.workspace.id,
          email: action.payload.email,
          fullName: action.payload.fullName,
          department: action.payload.department,
          designation: action.payload.designation,
          role: action.payload.role,
          status: "pending",
          invitedBy: actor.id,
          createdAt: now,
        });
        break;
      }

      case "update_member": {
        const member = state.profiles.find((p) => p.id === action.payload.id);
        if (member) {
          if (action.payload.role !== undefined) member.role = action.payload.role;
          if (action.payload.department !== undefined)
            member.department = action.payload.department;
          if (action.payload.designation !== undefined)
            member.designation = action.payload.designation;
          if (action.payload.isActive !== undefined)
            member.isActive = action.payload.isActive;
        }
        break;
      }

      case "add_widget": {
        const span: 1 | 2 | 4 = action.payload.widgetType.startsWith("kpi_")
          ? 1
          : 2;
        const widget: DashboardWidget = {
          id: randomUUID(),
          workspaceId: state.workspace.id,
          boardId: action.payload.boardId ?? null,
          widgetType: action.payload.widgetType,
          title: action.payload.title,
          span,
          position: state.widgets.length,
        };
        state.widgets.push(widget);
        break;
      }

      case "remove_widget": {
        state.widgets = state.widgets.filter((w) => w.id !== action.payload.id);
        break;
      }

      case "create_meeting": {
        const rec: MeetingRecording = {
          id: randomUUID(),
          workspaceId: state.workspace.id,
          boardId: action.payload.boardId ?? null,
          title: action.payload.title,
          recordedAt: now,
          durationMinutes: action.payload.durationMinutes,
          participants: action.payload.participants,
          summary: action.payload.summary,
          actionItems: action.payload.actionItems,
          recordingUrl: null,
        };
        state.meetings.unshift(rec);
        break;
      }

      case "create_knowledge": {
        const doc: KnowledgeFile = {
          id: randomUUID(),
          workspaceId: state.workspace.id,
          title: action.payload.title,
          category: action.payload.category,
          content: action.payload.content,
          fileName: `${action.payload.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`,
          filePath: null,
          authorId: actor.id,
          updatedAt: now,
        };
        state.knowledgeFiles.unshift(doc);
        break;
      }

      case "switch_user": {
        if (state.profiles.some((p) => p.id === action.payload.userId)) {
          state.currentUserId = action.payload.userId;
        }
        break;
      }
    }

    return writeLocalWorkspaceState(state);
  });
}
