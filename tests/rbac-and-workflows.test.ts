import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loginSchema, strictEmailSchema } from "@/lib/validations/schemas";

interface MockDb {
  workspace_settings: Array<Record<string, unknown>>;
  workspaces: Array<Record<string, unknown>>;
  profiles: Array<Record<string, unknown>>;
  team_invitations: Array<Record<string, unknown>>;
  boards: Array<Record<string, unknown>>;
  board_members: Array<Record<string, unknown>>;
  task_groups: Array<Record<string, unknown>>;
  tasks: Array<Record<string, unknown>>;
  task_assignees: Array<Record<string, unknown>>;
  task_comments: Array<Record<string, unknown>>;
  task_activity: Array<Record<string, unknown>>;
  notifications: Array<Record<string, unknown>>;
  daily_checkins: Array<Record<string, unknown>>;
  leave_records: Array<Record<string, unknown>>;
}

const mockState = vi.hoisted(() => ({
  authUser: null as {
    id: string;
    email: string;
    email_confirmed_at: string | null;
  } | null,
  signInResult: {
    user: null as {
      id: string;
      email: string;
      email_confirmed_at: string | null;
    } | null,
    error: null as { message: string } | null,
  },
  signOutCalls: 0,
  invitedEmails: [] as string[],
  db: {} as MockDb,
}));

function resetDb() {
  const now = new Date().toISOString();
  const nextWeek = new Date(Date.now() + 7 * 86400 * 1000).toISOString();

  mockState.authUser = null;
  mockState.signInResult = { user: null, error: null };
  mockState.signOutCalls = 0;
  mockState.invitedEmails = [];
  mockState.db = {
    workspace_settings: [
      {
        workspace_id: "ws-1",
        max_active_admins: 5,
        checkin_deadline_time: "10:30",
        working_days: [1, 2, 3, 4, 5],
        timezone: "Asia/Kolkata",
      },
    ],
    workspaces: [{ id: "ws-1", name: "Main workspace", slug: "main-workspace" }],
    profiles: [
      {
        id: "admin-1",
        full_name: "Anand Admin",
        email: "admin@vimimagic.com",
        avatar_url: null,
        avatar_color: "#0073ea",
        department: "Operations",
        department_id: null,
        designation: "Workspace Admin",
        role: "admin",
        account_status: "active",
        is_active: true,
        joined_at: now,
        created_at: now,
      },
      {
        id: "emp-1",
        full_name: "Karthik Employee",
        email: "karthik@vimimagic.com",
        avatar_url: null,
        avatar_color: "#fdab3d",
        department: "Marketing",
        department_id: null,
        designation: "Executive",
        role: "employee",
        account_status: "active",
        is_active: true,
        joined_at: now,
        created_at: now,
      },
      {
        id: "emp-suspended",
        full_name: "Suspended User",
        email: "suspended@vimimagic.com",
        avatar_url: null,
        avatar_color: "#df2f4a",
        department: "Ops",
        department_id: null,
        designation: "Associate",
        role: "employee",
        account_status: "suspended",
        is_active: false,
        joined_at: now,
        created_at: now,
      },
    ],
    team_invitations: [
      {
        id: "inv-admin-1",
        workspace_id: "ws-1",
        email: "admin@vimimagic.com",
        full_name: "Anand Admin",
        department: "Operations",
        designation: "Workspace Admin",
        role: "admin",
        status: "accepted",
        token: "tok-admin-1",
        expires_at: nextWeek,
        revoked_at: null,
        created_at: now,
      },
      {
        id: "inv-emp-1",
        workspace_id: "ws-1",
        email: "karthik@vimimagic.com",
        full_name: "Karthik Employee",
        department: "Marketing",
        designation: "Executive",
        role: "employee",
        status: "accepted",
        token: "tok-emp-1",
        expires_at: nextWeek,
        revoked_at: null,
        created_at: now,
      },
    ],
    boards: [
      {
        id: "board-1",
        workspace_id: "ws-1",
        name: "board",
        description: "Core board",
        color: "#0073ea",
        is_favorite: true,
        active_view: "table",
        position: 0,
        created_by: "admin-1",
        created_at: now,
        updated_at: now,
      },
    ],
    board_members: [{ board_id: "board-1", user_id: "emp-1" }],
    task_groups: [
      { id: "grp-1", board_id: "board-1", title: "To-Do", color: "#0073ea", position: 0 },
    ],
    tasks: [
      {
        id: "task-emp-1",
        board_id: "board-1",
        group_id: "grp-1",
        title: "Employee Existing Task",
        description: "Complete weekly brief",
        owner_id: "emp-1",
        assignee_ids: ["emp-1"],
        status: "working_on_it",
        priority: "medium",
        due_date: null,
        completed_at: null,
        completed_by: null,
        approval_status: "none",
        approved_at: null,
        approved_by: null,
        approval_note: "",
        is_employee_created: false,
        position: 0,
        created_by: "admin-1",
        updated_by: "admin-1",
        created_at: now,
        updated_at: now,
      },
    ],
    task_assignees: [{ task_id: "task-emp-1", profile_id: "emp-1", assigned_by: "admin-1" }],
    task_comments: [],
    task_activity: [],
    notifications: [],
    daily_checkins: [],
    leave_records: [],
  };
}

function createQueryBuilder(tableName: keyof MockDb) {
  let rows = [...mockState.db[tableName]];
  let op: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  let payload: unknown = null;
  let onConflictCol = "";
  const filters: Array<(r: Record<string, unknown>) => boolean> = [];

  const runMutation = () => {
    const table = mockState.db[tableName];
    const items = Array.isArray(payload) ? payload : [payload];

    if (op === "insert") {
      const inserted = (items as Array<Record<string, unknown>>).map((item, idx) => {
        const created = {
          id: item.id ?? `${String(tableName)}-${table.length + idx + 1}`,
          created_at: item.created_at ?? new Date().toISOString(),
          updated_at: item.updated_at ?? new Date().toISOString(),
          ...item,
        };
        table.push(created);
        return created;
      });
      return inserted;
    }

    if (op === "upsert") {
      const keys = onConflictCol.split(",").map((s) => s.trim()).filter(Boolean);
      const upserted: Array<Record<string, unknown>> = [];
      for (const item of items as Array<Record<string, unknown>>) {
        const matchIdx =
          keys.length > 0
            ? table.findIndex((existing) =>
                keys.every((k) => String(existing[k]) === String(item[k])),
              )
            : -1;
        if (matchIdx >= 0) {
          table[matchIdx] = {
            ...table[matchIdx],
            ...item,
            updated_at: new Date().toISOString(),
          };
          upserted.push(table[matchIdx]);
        } else {
          const created = {
            id: item.id ?? `${String(tableName)}-${table.length + 1}`,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            ...item,
          };
          table.push(created);
          upserted.push(created);
        }
      }
      return upserted;
    }

    if (op === "update") {
      const updated: Array<Record<string, unknown>> = [];
      for (let i = 0; i < table.length; i += 1) {
        if (filters.every((fn) => fn(table[i]))) {
          table[i] = {
            ...table[i],
            ...(payload as Record<string, unknown>),
            updated_at: new Date().toISOString(),
          };
          updated.push(table[i]);
        }
      }
      return updated;
    }

    if (op === "delete") {
      const remaining: Array<Record<string, unknown>> = [];
      const removed: Array<Record<string, unknown>> = [];
      for (const row of table) {
        if (filters.every((fn) => fn(row))) removed.push(row);
        else remaining.push(row);
      }
      mockState.db[tableName] = remaining;
      return removed;
    }

    return rows.filter((r) => filters.every((fn) => fn(r)));
  };

  const builder = {
    select() {
      return builder;
    },
    insert(data: unknown) {
      op = "insert";
      payload = data;
      return builder;
    },
    upsert(data: unknown, opts?: { onConflict?: string }) {
      op = "upsert";
      payload = data;
      onConflictCol = opts?.onConflict ?? "";
      return builder;
    },
    update(data: unknown) {
      op = "update";
      payload = data;
      return builder;
    },
    delete() {
      op = "delete";
      return builder;
    },
    eq(col: string, val: unknown) {
      filters.push((r) => r[col] === val);
      return builder;
    },
    ilike(col: string, val: string) {
      filters.push(
        (r) => String(r[col] ?? "").toLowerCase() === String(val ?? "").toLowerCase(),
      );
      return builder;
    },
    order(col: string, opts?: { ascending?: boolean }) {
      const asc = opts?.ascending !== false;
      rows = [...rows].sort((a, b) => {
        const av = String(a[col] ?? "");
        const bv = String(b[col] ?? "");
        return asc ? av.localeCompare(bv) : bv.localeCompare(av);
      });
      return builder;
    },
    limit(n: number) {
      rows = rows.slice(0, n);
      return builder;
    },
    async single() {
      const result = runMutation();
      if (result.length === 0) {
        return { data: null, error: { message: "Not found" } };
      }
      return { data: result[0], error: null };
    },
    async maybeSingle() {
      const result = runMutation();
      return { data: result[0] ?? null, error: null };
    },
    then(resolve: (val: { data: Array<Record<string, unknown>>; error: null }) => void) {
      const result = runMutation();
      resolve({ data: result, error: null });
    },
  };

  return builder;
}

const createClientMock = () => ({
  from: (table: keyof MockDb) => createQueryBuilder(table),
  auth: {
    getUser: async () => ({
      data: { user: mockState.authUser },
      error: mockState.authUser ? null : { message: "No session" },
    }),
    signInWithPassword: async () => ({
      data: { user: mockState.signInResult.user },
      error: mockState.signInResult.error,
    }),
    signOut: async () => {
      mockState.signOutCalls += 1;
      mockState.authUser = null;
      return { error: null };
    },
    admin: {
      inviteUserByEmail: async (email: string) => {
        mockState.invitedEmails.push(email);
        return { data: { user: { id: "new-user" } }, error: null };
      },
      updateUserById: async () => ({ data: {}, error: null }),
    },
  },
});

vi.mock("@/lib/supabase/config", () => ({
  PRODUCTION_APP_URL: "https://vimi-workspace.vercel.app",
  getAppOrigin: () => "https://vimi-workspace.vercel.app",
  isSupabaseConfigured: () => true,
  isServiceRoleConfigured: () => true,
  getAiConfigurationStatus: () => ({
    configured: false,
    activeProvider: null,
    model: null,
    availableProviders: [],
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => createClientMock(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => createClientMock(),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => createClientMock(),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => createClientMock(),
}));

import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as invitePost } from "@/app/api/admin/invite/route";
import { PATCH as employeesPatch } from "@/app/api/admin/employees/route";
import { POST as employeeTaskPost } from "@/app/api/employee/tasks/route";
import { DELETE as tasksDelete, PATCH as tasksPatch, POST as tasksPost } from "@/app/api/tasks/route";
import { POST as boardsPost } from "@/app/api/boards/route";
import { POST as approveTaskPost } from "@/app/api/admin/tasks/approve/route";
import { POST as checkinPost } from "@/app/api/checkins/route";
import { PATCH as profileMePatch } from "@/app/api/profile/me/route";
import { updateSession } from "@/lib/supabase/middleware";
import { canAssignActiveAdminSlot, countActiveAdmins, validateProfileAccess } from "@/lib/services/rbac-server";

describe("Vimi Workspace strict two-role RBAC, auth security & workflows", () => {
  beforeEach(() => {
    resetDb();
  });

  // 1 & 2: Invalid email input & random words in the email field
  it("rejects invalid email strings and random words at Zod and login route levels", async () => {
    expect(strictEmailSchema.safeParse("hello").success).toBe(false);
    expect(strictEmailSchema.safeParse("not-an-email").success).toBe(false);
    expect(strictEmailSchema.safeParse("user@invalid").success).toBe(false);
    expect(loginSchema.safeParse({ email: "randomwords", password: "secret" }).success).toBe(false);

    const res = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "randomwords", password: "password123" }),
      }),
    );
    expect(res.status).toBe(400);
  });

  // 3: Incorrect password
  it("returns 401 when password verification fails in Supabase Auth", async () => {
    mockState.signInResult = { user: null, error: { message: "Invalid login credentials" } };
    const res = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "karthik@vimimagic.com", password: "wrong-password" }),
      }),
    );
    expect(res.status).toBe(401);
  });

  // 4: Unverified email
  it("denies access and signs out user if email address is not verified", async () => {
    mockState.signInResult = {
      user: { id: "emp-1", email: "karthik@vimimagic.com", email_confirmed_at: null },
      error: null,
    };
    const res = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "karthik@vimimagic.com", password: "correct-password" }),
      }),
    );
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("EMAIL_NOT_VERIFIED");
    expect(mockState.signOutCalls).toBe(1);
  });

  // 5: Uninvited email
  it("blocks uninvited users without a valid invitation or profile record", async () => {
    mockState.signInResult = {
      user: {
        id: "stranger-99",
        email: "outsider@example.com",
        email_confirmed_at: new Date().toISOString(),
      },
      error: null,
    };
    const res = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "outsider@example.com", password: "password123" }),
      }),
    );
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("NOT_INVITED");
    expect(mockState.signOutCalls).toBe(1);
  });

  // 6: Suspended employee
  it("blocks login for suspended employee accounts", async () => {
    mockState.signInResult = {
      user: {
        id: "emp-suspended",
        email: "suspended@vimimagic.com",
        email_confirmed_at: new Date().toISOString(),
      },
      error: null,
    };
    const res = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "suspended@vimimagic.com", password: "password123" }),
      }),
    );
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("ACCOUNT_SUSPENDED");
    expect(mockState.signOutCalls).toBe(1);
  });

  // 7: Valid employee login -> redirects to /my-work
  it("authenticates a valid verified employee and returns /my-work redirect", async () => {
    mockState.signInResult = {
      user: {
        id: "emp-1",
        email: "karthik@vimimagic.com",
        email_confirmed_at: new Date().toISOString(),
      },
      error: null,
    };
    const res = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "karthik@vimimagic.com", password: "password123" }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.role).toBe("employee");
    expect(body.redirectTo).toBe("/my-work");
  });

  // 8: Valid admin login -> redirects to /admin
  it("authenticates a valid verified admin and returns /admin redirect", async () => {
    mockState.signInResult = {
      user: {
        id: "admin-1",
        email: "admin@vimimagic.com",
        email_confirmed_at: new Date().toISOString(),
      },
      error: null,
    };
    const res = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "admin@vimimagic.com", password: "password123" }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.role).toBe("admin");
    expect(body.redirectTo).toBe("/admin");
  });

  // 9: Employee creating a self-assigned task + notifying admins
  it("allows employees to create their own tasks, auto-assigns self, and notifies admins", async () => {
    mockState.authUser = {
      id: "emp-1",
      email: "karthik@vimimagic.com",
      email_confirmed_at: new Date().toISOString(),
    };

    const res = await employeeTaskPost(
      new Request("http://localhost:3000/api/employee/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          boardId: "board-1",
          title: "Prepare Q1 Ad Metrics",
          description: "Export weekly CTR report",
          priority: "high",
        }),
      }),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.task.owner_id).toBe("emp-1");
    expect(data.task.assignee_ids).toEqual(["emp-1"]);
    expect(data.task.is_employee_created).toBe(true);
    expect(
      mockState.db.notifications.some(
        (n) => n.recipient_id === "admin-1" && String(n.title).includes("Prepare Q1 Ad Metrics"),
      ),
    ).toBe(true);
  });

  // 10: Employee attempting to assign a task to someone else & self-promotion prevention
  it("blocks employees from assigning tasks to others and prevents role escalation", async () => {
    mockState.authUser = {
      id: "emp-1",
      email: "karthik@vimimagic.com",
      email_confirmed_at: new Date().toISOString(),
    };

    const resEmpEndpoint = await employeeTaskPost(
      new Request("http://localhost:3000/api/employee/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          boardId: "board-1",
          title: "Reassign attempt",
          ownerId: "admin-1",
        }),
      }),
    );
    expect(resEmpEndpoint.status).toBe(403);

    const resBoardTaskPost = await tasksPost(
      new Request("http://localhost:3000/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          boardId: "board-1",
          groupId: "grp-1",
          title: "Assign another user",
          ownerId: "emp-suspended",
        }),
      }),
    );
    expect(resBoardTaskPost.status).toBe(403);

    const resReassignPatch = await tasksPatch(
      new Request("http://localhost:3000/api/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "task-emp-1",
          ownerId: "admin-1",
        }),
      }),
    );
    expect(resReassignPatch.status).toBe(403);

    const resEscalation = await profileMePatch(
      new Request("http://localhost:3000/api/profile/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Karthik",
          designation: "Exec",
          role: "admin",
        }),
      }),
    );
    expect(resEscalation.status).toBe(403);
  });

  // 11 & 12: Employee completing a task + admin notification + admin verification
  it("records completion timestamp, notifies admins on completion, and supports admin confirmation", async () => {
    mockState.authUser = {
      id: "emp-1",
      email: "karthik@vimimagic.com",
      email_confirmed_at: new Date().toISOString(),
    };

    const doneRes = await tasksPatch(
      new Request("http://localhost:3000/api/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: "task-emp-1", status: "done" }),
      }),
    );
    expect(doneRes.status).toBe(200);
    const doneBody = await doneRes.json();
    expect(doneBody.task.completed_at).toBeTruthy();
    expect(doneBody.task.completed_by).toBe("emp-1");
    expect(doneBody.task.approval_status).toBe("pending_review");

    // Admin received both task completion and all-tasks-completed notifications
    expect(
      mockState.db.notifications.some(
        (n) =>
          n.recipient_id === "admin-1" &&
          String(n.title).toLowerCase().includes("task completed"),
      ),
    ).toBe(true);
    expect(
      mockState.db.notifications.some(
        (n) =>
          n.recipient_id === "admin-1" &&
          String(n.title).toLowerCase().includes("all assigned work completed"),
      ),
    ).toBe(true);

    // Admin confirms completion without losing completion timestamp
    mockState.authUser = {
      id: "admin-1",
      email: "admin@vimimagic.com",
      email_confirmed_at: new Date().toISOString(),
    };
    const approveRes = await approveTaskPost(
      new Request("http://localhost:3000/api/admin/tasks/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId: "task-emp-1",
          action: "confirm",
          note: "Verified cleanly",
        }),
      }),
    );
    expect(approveRes.status).toBe(200);
    const approveBody = await approveRes.json();
    expect(approveBody.task.approval_status).toBe("approved");
    expect(approveBody.task.completed_at).toBe(doneBody.task.completed_at);
  });

  // 13 & 14: Daily no_work & blocked notifications + leave guard
  it("notifies admins on daily no_work and blocked check-ins and rejects unapproved on_leave", async () => {
    mockState.authUser = {
      id: "emp-1",
      email: "karthik@vimimagic.com",
      email_confirmed_at: new Date().toISOString(),
    };

    const noWorkRes = await checkinPost(
      new Request("http://localhost:3000/api/checkins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "no_work", note: "Ready for new tasks" }),
      }),
    );
    expect(noWorkRes.status).toBe(200);
    expect(
      mockState.db.notifications.some(
        (n) => n.recipient_id === "admin-1" && String(n.title).includes("No Work Assigned"),
      ),
    ).toBe(true);

    const blockedRes = await checkinPost(
      new Request("http://localhost:3000/api/checkins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "blocked", note: "Need design signoff" }),
      }),
    );
    expect(blockedRes.status).toBe(200);
    expect(
      mockState.db.notifications.some(
        (n) => n.recipient_id === "admin-1" && String(n.title).includes("Blocked"),
      ),
    ).toBe(true);

    const unapprovedLeaveRes = await checkinPost(
      new Request("http://localhost:3000/api/checkins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "on_leave" }),
      }),
    );
    expect(unapprovedLeaveRes.status).toBe(403);
  });

  // 15 & 16: Five-admin maximum & attempt to create a 6th active administrator
  it("enforces maximum 5 active administrators and excludes inactive admins from active slots", async () => {
    // Seed 4 additional active admins (total 5 active admins) + 1 inactive admin
    for (let i = 2; i <= 5; i += 1) {
      mockState.db.profiles.push({
        id: `admin-${i}`,
        full_name: `Admin ${i}`,
        email: `admin${i}@vimimagic.com`,
        role: "admin",
        account_status: "active",
        is_active: true,
        department: "Ops",
        designation: "Admin",
        joined_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      });
    }
    mockState.db.profiles.push({
      id: "admin-inactive",
      full_name: "Former Admin",
      email: "former@vimimagic.com",
      role: "admin",
      account_status: "inactive",
      is_active: false,
      department: "Ops",
      designation: "Admin",
      joined_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    });

    mockState.db.profiles.push({
      id: "sa-owner",
      full_name: "Anand Owner",
      email: "anand.connectspvt@gmail.com",
      role: "super_admin",
      account_status: "active",
      is_active: true,
      department: "Leadership & Operations",
      designation: "Super Admin",
      joined_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    });

    type ProfileSlotRow = {
      id: string;
      role: string;
      account_status?: string;
      is_active?: boolean;
    };
    const typedProfiles = mockState.db.profiles as unknown as ProfileSlotRow[];
    expect(countActiveAdmins(typedProfiles)).toBe(5);
    expect(
      canAssignActiveAdminSlot({ profiles: typedProfiles, maxActiveAdmins: 5 }).allowed,
    ).toBe(false);

    mockState.authUser = {
      id: "sa-owner",
      email: "anand.connectspvt@gmail.com",
      email_confirmed_at: new Date().toISOString(),
    };

    // Attempt to invite 6th active admin -> rejected 409
    const invite6th = await invitePost(
      new Request("http://localhost:3000/api/admin/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Sixth Admin",
          email: "sixth@vimimagic.com",
          department: "Ops",
          designation: "Admin",
          role: "admin",
        }),
      }),
    );
    expect(invite6th.status).toBe(409);

    // Attempt to promote employee to 6th active admin -> rejected 409
    const promote6th = await employeesPatch(
      new Request("http://localhost:3000/api/admin/employees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "emp-1",
          role: "admin",
          accountStatus: "active",
        }),
      }),
    );
    expect(promote6th.status).toBe(409);

    // Deactivate one active admin -> active count becomes 4 even with inactive admin present -> inviting new admin succeeds!
    const deactivateRes = await employeesPatch(
      new Request("http://localhost:3000/api/admin/employees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: "admin-5", accountStatus: "inactive" }),
      }),
    );
    expect(deactivateRes.status).toBe(200);
    expect(
      countActiveAdmins(mockState.db.profiles as unknown as ProfileSlotRow[]),
    ).toBe(4);

    const invite5th = await invitePost(
      new Request("http://localhost:3000/api/admin/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Replacement Admin",
          email: "replacement@vimimagic.com",
          department: "Ops",
          designation: "Admin",
          role: "admin",
        }),
      }),
    );
    expect(invite5th.status).toBe(200);
  });

  // 17: Unauthorized direct URL & API access
  it("blocks unauthorized direct URL and API access via middleware and route guards", async () => {
    // Unauthenticated direct URL -> redirects to /login
    mockState.authUser = null;
    const anonAdminReq = new NextRequest("http://localhost:3000/admin");
    const anonAdminRes = await updateSession(anonAdminReq);
    expect(anonAdminRes.status).toBe(307);
    expect(anonAdminRes.headers.get("location")).toContain("/login");

    // Employee hitting /admin URL -> redirects to /access-denied
    mockState.authUser = {
      id: "emp-1",
      email: "karthik@vimimagic.com",
      email_confirmed_at: new Date().toISOString(),
    };
    const empAdminReq = new NextRequest("http://localhost:3000/admin");
    const empAdminRes = await updateSession(empAdminReq);
    expect(empAdminRes.status).toBe(307);
    expect(empAdminRes.headers.get("location")).toContain("/access-denied");

    // Employee hitting /team or /settings URL -> redirects to /access-denied
    const empTeamRes = await updateSession(new NextRequest("http://localhost:3000/team"));
    expect(empTeamRes.headers.get("location")).toContain("/access-denied");

    // Employee hitting admin-only APIs -> 403
    const delTaskRes = await tasksDelete(
      new Request("http://localhost:3000/api/tasks?id=task-emp-1", { method: "DELETE" }),
    );
    expect(delTaskRes.status).toBe(403);

    const createBoardRes = await boardsPost(
      new Request("http://localhost:3000/api/boards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Unauthorized Board" }),
      }),
    );
    expect(createBoardRes.status).toBe(403);

    const adminInviteRes = await invitePost(
      new Request("http://localhost:3000/api/admin/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Someone",
          email: "someone@vimimagic.com",
          role: "employee",
        }),
      }),
    );
    expect(adminInviteRes.status).toBe(403);

    // Unused-directly helper check to keep strict role verification exported & tested
    const check = validateProfileAccess({
      emailConfirmedAt: null,
      profile: null,
    });
    expect(check.ok).toBe(false);
  });
});
