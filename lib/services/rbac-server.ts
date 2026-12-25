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

export function isSuperAdminRole(role: string | null | undefined): boolean {
  return role === "super_admin";
}

export function isAdminOrSuperAdminRole(role: string | null | undefined): boolean {
  return role === "super_admin" || role === "admin";
}

export function getRoleRedirectPath(
  role: UserRole,
): "/super-admin" | "/admin" | "/my-work" {
  if (role === "super_admin") return "/super-admin";
  if (role === "admin") return "/admin";
  return "/my-work";
}

/**
 * Counts strictly active additional Admin accounts (`role === "admin"`).
 * The Super Admin does NOT consume one of the 5 Admin slots.
 * Inactive and suspended Admins do NOT consume active slots.
 */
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
    const status =
      p.accountStatus ??
      p.account_status ??
      (p.isActive ?? p.is_active ? "active" : "inactive");
    const active = p.isActive ?? p.is_active ?? status === "active";
    return p.role === "admin" && status === "active" && active === true;
  }).length;
}

export function countActiveSuperAdmins(
  profiles: Array<{
    role: string;
    accountStatus?: AccountStatus;
    account_status?: string;
    isActive?: boolean;
    is_active?: boolean;
  }>,
): number {
  return profiles.filter((p) => {
    const status =
      p.accountStatus ??
      p.account_status ??
      (p.isActive ?? p.is_active ? "active" : "inactive");
    const active = p.isActive ?? p.is_active ?? status === "active";
    return p.role === "super_admin" && status === "active" && active === true;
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
  | {
      ok: true;
      profile: EmployeeProfile;
      redirectTo: "/super-admin" | "/admin" | "/my-work";
    }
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
  if (role !== "super_admin" && role !== "admin" && role !== "employee") {
    return {
      ok: false,
      status: 403,
      code: "INVALID_ROLE",
      error: "Account role configuration is invalid. Contact the Super Admin.",
    };
  }

  const accountStatus: AccountStatus = (params.profile.account_status as AccountStatus) ??
    (params.profile.is_active ? "active" : "inactive");

  if (accountStatus === "suspended") {
    return {
      ok: false,
      status: 403,
      code: "ACCOUNT_SUSPENDED",
      error: "Your account has been suspended. Contact the Super Admin.",
    };
  }

  if (accountStatus === "inactive" || !params.profile.is_active) {
    return {
      ok: false,
      status: 403,
      code: "ACCOUNT_INACTIVE",
      error:
        accountStatus === "invited"
          ? "Please complete your invitation setup before signing in."
          : "Your account is inactive. Contact the Super Admin.",
    };
  }

  if (accountStatus === "invited") {
    return {
      ok: false,
      status: 403,
      code: "INVITATION_PENDING",
      error: "Please accept your invitation and create a password before signing in.",
    };
  }

  if (params.latestInvitation) {
    if (
      params.latestInvitation.status === "revoked" ||
      params.latestInvitation.revoked_at
    ) {
      return {
        ok: false,
        status: 403,
        code: "INVITATION_REVOKED",
        error: "Your workspace invitation has been revoked.",
      };
    }
    if (params.latestInvitation.status === "pending") {
      return {
        ok: false,
        status: 403,
        code: "INVITATION_PENDING",
        error: "Please complete your invitation setup before signing in.",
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
    designation: params.profile.designation ?? "Employee",
    role: role as UserRole,
    accountStatus,
    isActive: params.profile.is_active,
    joinedAt: params.profile.joined_at ?? params.profile.created_at,
    createdAt: params.profile.created_at,
  };

  return {
    ok: true,
    profile: mapped,
    redirectTo: getRoleRedirectPath(mapped.role),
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
  if (!isAdminOrSuperAdminRole(auth.context.profile.role)) {
    return {
      ok: false,
      status: 403,
      code: "ADMIN_REQUIRED",
      error: "Administrator privileges are required for this operation.",
    };
  }
  return auth;
}

export async function requireSuperAdminProfile(): Promise<AuthCheckResult> {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) return auth;
  if (!isSuperAdminRole(auth.context.profile.role)) {
    return {
      ok: false,
      status: 403,
      code: "SUPER_ADMIN_REQUIRED",
      error: "Super Admin authority is required for this operation.",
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
    .select("id, role, account_status, is_active")
    .eq("is_active", true);

  const activeAdmins = (admins ?? []).filter(
    (a) =>
      isAdminOrSuperAdminRole(a.role) &&
      (!a.account_status || a.account_status === "active"),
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

export async function logRoleChangeAudit(params: {
  actorId: string;
  actorEmail: string;
  targetProfileId?: string | null;
  targetEmail: string;
  action: string;
  previousRole?: string | null;
  newRole?: string | null;
  previousStatus?: string | null;
  newStatus?: string | null;
  details: string;
}) {
  const admin = createSupabaseAdminClient();
  try {
    await admin.from("role_change_audit").insert({
      actor_profile_id: params.actorId,
      actor_email: params.actorEmail,
      target_profile_id: params.targetProfileId ?? null,
      target_email: params.targetEmail,
      action: params.action,
      previous_role: params.previousRole ?? null,
      new_role: params.newRole ?? null,
      previous_status: params.previousStatus ?? null,
      new_status: params.newStatus ?? null,
      details: params.details,
    });
  } catch {
    // Gracefully skip if migration 0003 has not been executed yet
  }

  const { data: anyBoard } = await admin
    .from("boards")
    .select("id")
    .limit(1)
    .maybeSingle();
  if (anyBoard) {
    await admin.from("task_activity").insert({
      board_id: anyBoard.id,
      actor_id: params.actorId,
      action: params.action,
      entity_type: "profile",
      field_name: "role",
      old_value: params.previousRole ?? null,
      new_value: params.newRole ?? null,
      summary: params.details,
    });
  }
}
