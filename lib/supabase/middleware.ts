import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isServiceRoleConfigured, isSupabaseConfigured } from "./config";
import { createSupabaseAdminClient } from "./admin";
import { validateProfileAccess } from "@/lib/services/rbac-server";

const PUBLIC_PATHS = new Set([
  "/login",
  "/accept-invite",
  "/reset-password",
  "/access-denied",
  "/api/health",
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/reset-password",
  "/api/auth/accept-invite",
  "/api/auth/callback",
  "/api/auth/bootstrap",
]);

const SUPER_ADMIN_ONLY_PREFIXES = ["/super-admin", "/api/super-admin"];
const ADMIN_ONLY_PREFIXES = ["/admin", "/team", "/settings", "/api/admin"];

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isPublic =
    PUBLIC_PATHS.has(pathname) ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/brand") ||
    pathname.startsWith("/api/health");

  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) {
    if (isPublic) return NextResponse.next({ request });
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Supabase authentication is not configured." },
        { status: 503 },
      );
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    return NextResponse.redirect(loginUrl);
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    if (isPublic) return response;
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Validate active database profile, email verification, and invitation acceptance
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

  const access = validateProfileAccess({
    emailConfirmedAt: user.email_confirmed_at,
    profile,
    latestInvitation: invRows?.[0] ?? null,
  });

  if (!access.ok) {
    if (isPublic) return response;
    await supabase.auth.signOut();
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: access.error, code: access.code }, { status: access.status });
    }
    const targetUrl = request.nextUrl.clone();
    targetUrl.pathname = access.code === "INVITATION_PENDING" ? "/accept-invite" : "/login";
    targetUrl.searchParams.set("error", access.code);
    return NextResponse.redirect(targetUrl);
  }

  // Redirect authenticated users from / or /login to their role home
  if (pathname === "/" || pathname === "/login") {
    const dest = request.nextUrl.clone();
    dest.pathname = access.redirectTo;
    return NextResponse.redirect(dest);
  }

  // Enforce strict three-role separation on Super Admin and Admin routes
  const isSuperAdminOnly = SUPER_ADMIN_ONLY_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (isSuperAdminOnly && access.profile.role !== "super_admin") {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Super Admin privileges required." },
        { status: 403 },
      );
    }
    const deniedUrl = request.nextUrl.clone();
    deniedUrl.pathname = "/access-denied";
    return NextResponse.redirect(deniedUrl);
  }

  const isAdminOnly = ADMIN_ONLY_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  if (
    isAdminOnly &&
    access.profile.role !== "admin" &&
    access.profile.role !== "super_admin"
  ) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Administrator privileges required." },
        { status: 403 },
      );
    }
    const deniedUrl = request.nextUrl.clone();
    deniedUrl.pathname = "/access-denied";
    return NextResponse.redirect(deniedUrl);
  }

  return response;
}
