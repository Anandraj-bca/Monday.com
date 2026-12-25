import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { getAppOrigin, PRODUCTION_APP_URL } from "@/lib/supabase/config";
import {
  canAssignActiveAdminSlot,
  countActiveAdmins,
  countActiveSuperAdmins,
  getRoleRedirectPath,
  isAdminOrSuperAdminRole,
  isSuperAdminRole,
  validateProfileAccess,
} from "@/lib/services/rbac-server";
import {
  invitableRoleSchema,
  transferOwnershipSchema,
  updateWorkspaceSettingsSchema,
} from "@/lib/validations/schemas";

const mockAuthState = vi.hoisted(() => ({
  authUser: null as {
    id: string;
    email: string;
    email_confirmed_at: string | null;
  } | null,
  profiles: [] as Array<Record<string, unknown>>,
  invitations: [] as Array<Record<string, unknown>>,
  workspaces: [{ id: "ws-1", name: "Main workspace" }],
  settings: [{ workspace_id: "ws-1", max_active_admins: 5 }],
  audit: [] as Array<Record<string, unknown>>,
}));

function makeBuilder(rows: Array<Record<string, unknown>>) {
  let current = [...rows];
  let op: "select" | "insert" | "update" | "upsert" = "select";
  let payload: unknown = null;
  const filters: Array<(r: Record<string, unknown>) => boolean> = [];

  const exec = () => {
    if (op === "insert") {
      const items = Array.isArray(payload) ? payload : [payload];
      for (const it of items as Array<Record<string, unknown>>) {
        rows.push({ id: `row-${rows.length + 1}`, ...it });
      }
      return items as Array<Record<string, unknown>>;
    }
    if (op === "upsert") {
      const it = payload as Record<string, unknown>;
      const created = { id: `row-${rows.length + 1}`, ...it };
      rows.push(created);
      return [created];
    }
    if (op === "update") {
      const updated: Array<Record<string, unknown>> = [];
      for (let i = 0; i < rows.length; i += 1) {
        if (filters.every((f) => f(rows[i]))) {
          rows[i] = { ...rows[i], ...(payload as Record<string, unknown>) };
          updated.push(rows[i]);
        }
      }
      return updated;
    }
    return current.filter((r) => filters.every((f) => f(r)));
  };

  const b = {
    select: () => b,
    insert: (p: unknown) => {
      op = "insert";
      payload = p;
      return b;
    },
    upsert: (p: unknown) => {
      op = "upsert";
      payload = p;
      return b;
    },
    update: (p: unknown) => {
      op = "update";
      payload = p;
      return b;
    },
    eq: (k: string, v: unknown) => {
      filters.push((r) => r[k] === v);
      return b;
    },
    ilike: (k: string, v: string) => {
      filters.push((r) => String(r[k] ?? "").toLowerCase() === v.toLowerCase());
      return b;
    },
    order: () => b,
    limit: (n: number) => {
      current = current.slice(0, n);
      return b;
    },
    single: async () => {
      const res = exec();
      return { data: res[0] ?? null, error: res[0] ? null : { message: "not found" } };
    },
    maybeSingle: async () => {
      const res = exec();
      return { data: res[0] ?? null, error: null };
    },
    then: (resolve: (v: { data: Array<Record<string, unknown>>; error: null }) => void) =>
      resolve({ data: exec(), error: null }),
  };
  return b;
}

const mockSb = () => ({
  from: (table: string) => {
    if (table === "profiles") return makeBuilder(mockAuthState.profiles);
    if (table === "team_invitations") return makeBuilder(mockAuthState.invitations);
    if (table === "workspaces") return makeBuilder(mockAuthState.workspaces);
    if (table === "workspace_settings") return makeBuilder(mockAuthState.settings);
    if (table === "role_change_audit") return makeBuilder(mockAuthState.audit);
    return makeBuilder([]);
  },
  auth: {
    getUser: async () => ({
      data: { user: mockAuthState.authUser },
      error: null,
    }),
    signOut: async () => ({ error: null }),
    admin: {
      inviteUserByEmail: async () => ({ data: {}, error: null }),
    },
  },
});

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => mockSb(),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => mockSb(),
}));
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => mockSb(),
}));

import { POST as invitePost } from "@/app/api/admin/invite/route";
import { PATCH as employeesPatch } from "@/app/api/admin/employees/route";
import { POST as transferPost } from "@/app/api/super-admin/transfer-ownership/route";
import { updateSession } from "@/lib/supabase/middleware";

describe("Super Admin hierarchy, ownership protection & production URL guarantees", () => {
  const prevEnv = {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anon: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    svc: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-key";
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = prevEnv.url;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevEnv.anon;
    process.env.SUPABASE_SERVICE_ROLE_KEY = prevEnv.svc;
  });

  it("routes super_admin -> /super-admin, admin -> /admin, employee -> /my-work", () => {
    expect(getRoleRedirectPath("super_admin")).toBe("/super-admin");
    expect(getRoleRedirectPath("admin")).toBe("/admin");
    expect(getRoleRedirectPath("employee")).toBe("/my-work");
    expect(isSuperAdminRole("super_admin")).toBe(true);
    expect(isSuperAdminRole("admin")).toBe(false);
    expect(isAdminOrSuperAdminRole("super_admin")).toBe(true);
    expect(isAdminOrSuperAdminRole("admin")).toBe(true);
    expect(isAdminOrSuperAdminRole("employee")).toBe(false);
  });

  it("excludes Super Admin from the 5-admin active slot limit", () => {
    const profiles = [
      { id: "sa-1", role: "super_admin", account_status: "active", is_active: true },
      { id: "a-1", role: "admin", account_status: "active", is_active: true },
      { id: "a-2", role: "admin", account_status: "active", is_active: true },
      { id: "a-3", role: "admin", account_status: "active", is_active: true },
      { id: "a-4", role: "admin", account_status: "active", is_active: true },
      { id: "a-5", role: "admin", account_status: "inactive", is_active: false },
    ];
    expect(countActiveSuperAdmins(profiles)).toBe(1);
    expect(countActiveAdmins(profiles)).toBe(4);
    // 5th active Admin slot is still open because super_admin and inactive admin do not consume slots
    expect(canAssignActiveAdminSlot({ profiles, maxActiveAdmins: 5 }).allowed).toBe(true);
  });

  it("blocks Admins from inviting Admins or modifying the Super Admin account", async () => {
    const now = new Date().toISOString();
    mockAuthState.profiles = [
      {
        id: "sa-1",
        full_name: "Owner",
        email: "anand.connectspvt@gmail.com",
        role: "super_admin",
        account_status: "active",
        is_active: true,
        created_at: now,
      },
      {
        id: "adm-1",
        full_name: "Regular Admin",
        email: "adm@vimimagic.in",
        role: "admin",
        account_status: "active",
        is_active: true,
        created_at: now,
      },
    ];
    mockAuthState.invitations = [];
    mockAuthState.authUser = {
      id: "adm-1",
      email: "adm@vimimagic.in",
      email_confirmed_at: now,
    };

    // Regular Admin cannot invite another Admin
    const inviteAdminRes = await invitePost(
      new Request("https://vimi-workspace.vercel.app/api/admin/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Another Admin",
          email: "other@vimimagic.in",
          department: "Ops",
          designation: "Admin",
          role: "admin",
        }),
      }),
    );
    expect(inviteAdminRes.status).toBe(403);

    // Regular Admin cannot modify Super Admin account
    const touchSuperAdmin = await employeesPatch(
      new Request("https://vimi-workspace.vercel.app/api/admin/employees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: "sa-1", accountStatus: "suspended" }),
      }),
    );
    expect(touchSuperAdmin.status).toBe(403);

    // Regular Admin cannot access /super-admin URL directly
    const origUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const origAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const origSvc = process.env.SUPABASE_SERVICE_ROLE_KEY;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
    try {
      const mwRes = await updateSession(
        new NextRequest("https://vimi-workspace.vercel.app/super-admin"),
      );
      expect(mwRes.status).toBe(307);
      expect(mwRes.headers.get("location")).toContain("/access-denied");
    } finally {
      process.env.NEXT_PUBLIC_SUPABASE_URL = origUrl;
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = origAnon;
      process.env.SUPABASE_SERVICE_ROLE_KEY = origSvc;
    }
  });

  it("allows only explicit Super Admin ownership transfer and validates schemas", async () => {
    expect(invitableRoleSchema.safeParse("super_admin").success).toBe(false);
    expect(updateWorkspaceSettingsSchema.safeParse({ maxActiveAdmins: 8 }).success).toBe(true);
    expect(
      transferOwnershipSchema.safeParse({
        targetUserId: "adm-1",
        confirmationText: "wrong",
      }).success,
    ).toBe(false);

    const now = new Date().toISOString();
    mockAuthState.profiles = [
      {
        id: "sa-1",
        full_name: "Owner",
        email: "anand.connectspvt@gmail.com",
        role: "super_admin",
        account_status: "active",
        is_active: true,
        created_at: now,
      },
      {
        id: "adm-1",
        full_name: "Successor",
        email: "successor@vimimagic.in",
        role: "admin",
        account_status: "active",
        is_active: true,
        created_at: now,
      },
    ];
    mockAuthState.authUser = {
      id: "sa-1",
      email: "anand.connectspvt@gmail.com",
      email_confirmed_at: now,
    };

    const res = await transferPost(
      new Request("https://vimi-workspace.vercel.app/api/super-admin/transfer-ownership", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId: "adm-1",
          confirmationText: "TRANSFER OWNERSHIP",
        }),
      }),
    );
    expect(res.status).toBe(200);
    expect(mockAuthState.profiles.find((p) => p.id === "adm-1")?.role).toBe("super_admin");
    expect(mockAuthState.profiles.find((p) => p.id === "sa-1")?.role).toBe("admin");
  });

  it("never returns localhost from getAppOrigin in production mode", () => {
    const prevEnv = process.env.NODE_ENV;
    const prevUrl = process.env.NEXT_PUBLIC_APP_URL;
    const prevVercel = process.env.VERCEL;
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    process.env.VERCEL = "1";
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
    try {
      expect(getAppOrigin()).toBe(PRODUCTION_APP_URL);
      expect(getAppOrigin(new Request("http://localhost:3000/api/admin/invite"))).toBe(
        PRODUCTION_APP_URL,
      );
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
      process.env.VERCEL = prevVercel;
      process.env.NEXT_PUBLIC_APP_URL = prevUrl;
    }

    const validSa = validateProfileAccess({
      emailConfirmedAt: new Date().toISOString(),
      profile: {
        id: "sa-1",
        full_name: "Anand",
        email: "anand.connectspvt@gmail.com",
        avatar_url: null,
        avatar_color: "#0073ea",
        department: "Leadership",
        designation: "Super Admin",
        role: "super_admin",
        account_status: "active",
        is_active: true,
        created_at: new Date().toISOString(),
      },
    });
    expect(validSa.ok).toBe(true);
    if (validSa.ok) {
      expect(validSa.redirectTo).toBe("/super-admin");
    }
  });
});
