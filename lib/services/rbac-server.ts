import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/supabase/config";
import type { AccountStatus, EmployeeProfile, UserRole } from "@/types/domain";

export const DEFAULT_MAX_ACTIVE_ADMINS = 5;

export interface AuthenticatedContext {
  userId: string;
  email: string;
  profile: EmployeeProfile;
}

export type AuthCheckResult =
  | { ok: true; context: AuthenticatedContext }
  | { ok: false; status: number; code: string; error: string };

export function countActiveAdmins(
  profiles: Array<{
    role: string;
    accountStatus?: AccountStatus;
    account_status?: string;
    isActive?: boolean;
    is_active?: boolean;
  }>,
): number {
  return profiles.filter((p) => {
    const status = p.accountStatus ?? p.account_status ?? (p.isActive ?? p.is_active ? "active" : "inactive");
    const active = p.isActive ?? p.is_active ?? status === "active";
    return p.role === "admin" && status === "active" && active === true;
  }).length;
}

export function canAssignActiveAdminSlot(params: {
  profiles: Array<{
    id: string;
    role: string;
    accountStatus?: AccountStatus;
    account_status?: string;
    isActive?: boolean;
    is_active?: boolean;
  }>;
  maxActiveAdmins: number;
  targetProfileId?: string;
}): { allowed: boolean; currentActiveAdmins: number; maxActiveAdmins: number } {
  const others = params.targetProfileId
    ? params.profiles.filter((p) => p.id !== params.targetProfileId)
    : params.profiles;
  const currentActiveAdmins = countActiveAdmins(others);
  return {
    allowed: currentActiveAdmins < params.maxActiveAdmins,
    currentActiveAdmins,
    maxActiveAdmins: params.maxActiveAdmins,
  };
}

export function validateProfileAccess(params: {
  emailConfirmedAt: string | null | undefined;
  profile: {
    id: string;
    full_name: string;
    email: string;
    avatar_url: string | null;
    avatar_color: string | null;
    department: string | null;
    department_id?: string | null;
    designation: string | null;
    role: string;
    account_status?: string | null;
    is_active: boolean;
    joined_at?: string | null;
    created_at: string;
  } | null;
  latestInvitation?: {
    status: string;
    expires_at?: string | null;
    revoked_at?: string | null;
  } | null;
}):
  | { ok: true; profile: EmployeeProfile; redirectTo: "/admin" | "/my-work" }
  | { ok: false; status: number; code: string; error: string } {
  if (!params.emailConfirmedAt) {
    return {
      ok: false,
      status: 403,
      code: "EMAIL_NOT_VERIFIED",
      error: "Please verify your email address before signing in.",
    };
  }

  if (!params.profile) {
    return {
      ok: false,
      status: 403,
      code: "NOT_INVITED",
      error: "Access denied. Only invited Vimi Magic employees can access this workspace.",
    };
  }

  const role = params.profile.role;
  if (role !== "admin" && role !== "employee") {
    return {
      ok: false,
      status: 403,
      code: "INVALID_ROLE",
      error: "Your account role is invalid. Contact an administrator.",
    };
  }

  const accountStatus = (params.profile.account_status ??
    (params.profile.is_active ? "active" : "inactive")) as AccountStatus;

  if (accountStatus === "suspended") {
    return {
      ok: false,
      status: 403,
      code: "ACCOUNT_SUSPENDED",
      error: "Your account has been suspended by an administrator.",
    };
  }

  if (accountStatus === "inactive" || !params.profile.is_active) {
    return {
      ok: false,
      status: 403,
      code: "ACCOUNT_INACTIVE",
      error: "Your account is inactive. Contact an administrator to reactivate access.",
    };
  }

  if (accountStatus === "invited") {
    return {
      ok: false,
      status: 403,
      code: "INVITATION_PENDING",
      error: "Please complete your invitation acceptance before accessing the workspace.",
    };
  }

  if (params.latestInvitation) {
    const invStatus = params.latestInvitation.status;
    if (invStatus === "revoked" || params.latestInvitation.revoked_at) {
      return {
        ok: false,
        status: 403,
        code: "INVITATION_REVOKED",
        error: "Your workspace invitation was revoked.",
      };
    }
    if (invStatus === "pending") {
      return {
        ok: false,
        status: 403,
        code: "INVITATION_PENDING",
        error: "Please complete invitation acceptance before signing in.",
      };
    }
    if (invStatus === "expired") {
      return {
        ok: false,
        status: 403,
        code: "INVITATION_EXPIRED",
        error: "Your workspace invitation has expired.",
      };
    }
  }

  const mapped: EmployeeProfile = {
    id: params.profile.id,
    fullName: params.profile.full_name,
    email: params.profile.email,
    avatarUrl: params.profile.avatar_url,
    avatarColor: params.profile.avatar_color ?? "#0073ea",
    department: params.profile.department ?? "Operations",
    departmentId: params.profile.department_id ?? null,
    designation: params.profile.designation ?? (role === "admin" ? "Workspace Admin" : "Employee"),
    role: role as UserRole,
    accountStatus,
    isActive: params.profile.is_active,
    joinedAt: params.profile.joined_at ?? params.profile.created_at,
    createdAt: params.profile.created_at,
  };

  return {
    ok: true,
    profile: mapped,
    redirectTo: role === "admin" ? "/admin" : "/my-work",
  };
}

export async function requireAuthenticatedProfile(): Promise<AuthCheckResult> {
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) {
    return {
      ok: false,
      status: 503,
      code: "SUPABASE_NOT_CONFIGURED",
      error: "Supabase authentication is not configured on the server.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHENTICATED",
      error: "Authentication required.",
    };
  }

  const admin = createSupabaseAdminClient();
  const [{ data: profile }, { data: invRows }] = await Promise.all([
    admin.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    admin
      .from("team_invitations")
      .select("status, expires_at, revoked_at")
      .ilike("email", user.email ?? "")
      .order("created_at", { ascending: false })
      .limit(1),
  ]);

  const check = validateProfileAccess({
    emailConfirmedAt: user.email_confirmed_at,
    profile,
    latestInvitation: invRows?.[0] ?? null,
  });

  if (!check.ok) {
    return check;
  }

  return {
    ok: true,
    context: {
      userId: user.id,
      email: user.email ?? check.profile.email,
      profile: check.profile,
    },
  };
}

export async function requireAdminProfile(): Promise<AuthCheckResult> {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) return auth;
  if (auth.context.profile.role !== "admin") {
    return {
      ok: false,
      status: 403,
      code: "ADMIN_REQUIRED",
      error: "Administrator privileges are required for this operation.",
    };
  }
  return auth;
}

export async function getMaxActiveAdmins(): Promise<number> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("workspace_settings")
    .select("max_active_admins")
    .limit(1)
    .maybeSingle();
  return data?.max_active_admins ?? DEFAULT_MAX_ACTIVE_ADMINS;
}

export async function notifyAllActiveAdmins(params: {
  actorId: string;
  title: string;
  body: string;
  kind: "assigned" | "updated" | "deadline" | "comment" | "overdue";
  taskId?: string | null;
  boardId?: string | null;
}) {
  const admin = createSupabaseAdminClient();
  const { data: admins } = await admin
    .from("profiles")
    .select("id, account_status, is_active")
    .eq("role", "admin")
    .eq("is_active", true);

  const activeAdmins = (admins ?? []).filter(
    (a) => !a.account_status || a.account_status === "active",
  );
  if (activeAdmins.length === 0) return;

  await admin.from("notifications").insert(
    activeAdmins.map((adm) => ({
      recipient_id: adm.id,
      actor_id: params.actorId,
      task_id: params.taskId ?? null,
      board_id: params.boardId ?? null,
      kind: params.kind,
      title: params.title,
      body: params.body,
    })),
  );
}
