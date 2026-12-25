# VIMI WORKSPACE — Service, API & Component Contracts

## 1. API Routes (`app/api/**`)

| Endpoint | Method(s) | Purpose | Validation / Auth |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | Reports `persistenceMode: "supabase"`, Supabase readiness, and AI provider readiness | Public health metadata (no secrets) |
| `/api/auth/login` | `POST` | Strict Zod email + Supabase `signInWithPassword` + verified email + active non-suspended profile + accepted invite; returns role redirect (`/admin` or `/my-work`) | Strict Zod (`loginSchema`) + `validateProfileAccess` |
| `/api/auth/logout` | `POST` | Signs out Supabase session cookie | Authenticated/session cookie |
| `/api/auth/reset-password` | `POST` | Triggers Supabase password reset email redirecting to `/reset-password` | `resetPasswordRequestSchema` |
| `/api/auth/accept-invite` | `GET`, `POST` | Validates token (`pending`, non-revoked, non-expired), checks 5-admin slot limit, confirms email, activates `profiles` row, marks invitation `accepted` | `acceptInviteSchema` + server 5-admin cap |
| `/api/auth/bootstrap` | `GET`, `POST` | One-time initial admin bootstrap locked (`409`) once first profile exists | Service role + `strictEmailSchema` |
| `/api/admin/invite` | `POST`, `PATCH` | Invites new Admin/Employee (`inviteUserByEmail`, 5-admin cap, 7-day expiry) and revokes/resends pending invitations | `requireAdminProfile` |
| `/api/admin/employees` | `PATCH` | Updates employee role, `accountStatus` (`active`/`inactive`/`suspended`/`invited`), department, designation with 5-admin cap & audit log | `requireAdminProfile` |
| `/api/admin/tasks/approve` | `POST` | Admin review of completed tasks (`confirm`, `reopen`, `request_changes`) with comment, activity log & owner notification | `requireAdminProfile` |
| `/api/admin/leave` | `POST` | Approves or revokes employee `leave_records` for a given date | `requireAdminProfile` |
| `/api/admin/checkins/remind` | `POST` | Detects active employees missing daily check-in (excluding approved leave) and notifies admins | `requireAdminProfile` |
| `/api/employee/tasks` | `POST` | Employee self-created task creation (auto-assigned to self, notifies admins, explicitly rejects `403 FORBIDDEN_ASSIGNMENT` if assigning others) | `requireAuthenticatedProfile` |
| `/api/checkins` | `POST` | Submits daily check-in (`working`, `no_work`, `blocked`, `on_leave` gated by approved leave); notifies admins on `no_work`/`blocked` | `requireAuthenticatedProfile` |
| `/api/profile/me` | `PATCH` | Permitted employee profile updates (`fullName`, `designation`); blocks `403` role/status escalation | `requireAuthenticatedProfile` |
| `/api/boards` | `GET`, `POST`, `PATCH`, `DELETE` | Reads authorized boards (`GET`); Admin-only create/rename/delete (`POST`/`PATCH`/`DELETE`) | `requireAuthenticatedProfile` / `requireAdminProfile` |
| `/api/tasks` | `GET`, `POST`, `PATCH`, `DELETE` | Task CRUD; blocks employee assignment to others (`403`), records completion timestamp + `pending_review` approval state, notifies admins on completion & all-tasks-done; Admin-only `DELETE` | `requireAuthenticatedProfile` / `requireAdminProfile` |
| `/api/ai` | `GET`, `POST` | Authenticated Gemini AI assistant over role-scoped board/task context; never exposes keys | `requireAuthenticatedProfile` |
| `/api/uploads` | `POST`, `GET` | Authenticated Supabase Storage uploads & signed downloads scoped to authorized tasks | `requireAuthenticatedProfile` |
| `/api/workspace-state` | `GET`, `POST` | Permanently returns `410 Gone` (local unauthenticated fallback disabled) | Disabled |

## 2. Role Redirects & Route Protection (`proxy.ts` -> `lib/supabase/middleware.ts`)

- Unauthenticated request to `/admin`, `/my-work`, `/workspace`, `/boards/*`, `/dashboard`, `/team`, `/settings` -> `/login`.
- Authenticated `admin` on `/` or `/login` -> `/admin`.
- Authenticated `employee` on `/` or `/login` -> `/my-work`.
- Non-admin accessing `/admin*`, `/team*`, `/settings*` -> `/access-denied`; `/api/admin*` -> `403 Forbidden`.
- Unverified email, suspended/inactive profile, or uninvited user -> session cleared + redirected to `/login?error=access_denied`.

## 3. UI Panels & Components

- **Interactive Wave-Morph Auth (`WaveMorphAuthCard`)**: Animated SVG Bezier sweep between Sign In, Accept Invitation, and Forgot Password (`No public registration`).
- **Admin Control Panel (`/admin`, `/admin/employees`)**: Org KPIs, Active Admin Slot Counter (`X / 5`), Task Verification Queue, Daily Check-In Monitor, Leave Approvals, All Tasks Reassignment, Employee Directory, Invitation Revoke/Resend, and Audit Logs.
- **Employee Workspace (`/my-work`)**: Personal KPIs, Daily Work Check-In card, `+ Add Task` self-assignment modal, Deadline-grouped Tasks with Admin Verification badges, Notifications, Personal Activity, and Permitted Profile Editor.
- **Shared Monday-Style Board & Reporting (`BoardTable`, `KanbanBoard`, `TaskDetailDrawer`, `DashboardReporting`)**: Synchronized Main Table, Kanban, Task Detail Drawer (with Admin Completion Verification bar), Charts, and Gemini Sidekick.
