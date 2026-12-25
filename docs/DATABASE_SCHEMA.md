# VIMI WORKSPACE — Database Schema & RLS Specification

Canonical SQL migrations:
1. [`supabase/migrations/202612250001_initial_vimi_workspace.sql`](../supabase/migrations/202612250001_initial_vimi_workspace.sql)
2. [`supabase/migrations/202612250002_two_role_rbac_checkins_approval.sql`](../supabase/migrations/202612250002_two_role_rbac_checkins_approval.sql)

Seed dataset: [`supabase/seed.sql`](../supabase/seed.sql)

## Core Tables

| Table | Purpose | Key Columns |
| :--- | :--- | :--- |
| `workspaces` | Single Vimi Magic organization workspace (`Main workspace`) | `id`, `name`, `slug`, `description`, `created_by`, `created_at` |
| `workspace_settings` | Configurable governance limits & check-in schedule | `workspace_id`, `max_active_admins` (default `5`), `checkin_deadline_time`, `working_days`, `timezone` |
| `departments` | Vimi Magic internal departments | `id`, `workspace_id`, `name`, `description` |
| `profiles` | Internal Vimi Magic employees (extends `auth.users`) | `id` (FK `auth.users`), `full_name`, `email`, `avatar_url`, `department`, `department_id`, `designation`, `role` (`admin` \| `employee`), `account_status` (`invited` \| `active` \| `inactive` \| `suspended`), `is_active`, `joined_at` |
| `team_invitations` | Invitation-only employee onboarding with expiry & revocation (`invitations` view alias) | `id`, `workspace_id`, `email`, `full_name`, `department`, `designation`, `role` (`admin` \| `employee`), `status` (`pending` \| `accepted` \| `revoked` \| `expired`), `invited_by`, `token`, `expires_at`, `accepted_at`, `revoked_at` |
| `boards` | Project & operational boards in Workspace Content | `id`, `workspace_id`, `name`, `description`, `color`, `is_favorite`, `visible_columns` (`jsonb`), `active_view` (`table` \| `kanban`), `created_by`, `position` |
| `board_members` | Authorized board access for Employees | `board_id`, `profile_id` (`user_id` FK), `board_role` (`owner` \| `editor` \| `viewer`) |
| `task_groups` | Monday-style task groups (`To-Do`, `In Progress`, `Completed`, custom) | `id`, `board_id`, `title`, `color`, `position`, `is_collapsed` |
| `tasks` | Core task items with owner, completion, admin approval & timestamps | `id`, `board_id`, `group_id`, `title`, `description`, `owner_id`, `assignee_ids` (`uuid[]`), `status`, `priority`, `due_date`, `completed_at`, `completed_by`, `approval_status` (`none` \| `pending_review` \| `approved` \| `changes_requested`), `approved_at`, `approved_by`, `approval_note`, `is_employee_created` |
| `task_assignees` | Relational task assignee mapping | `task_id`, `profile_id`, `assigned_by`, `created_at` |
| `daily_checkins` | Daily employee work status check-ins | `id`, `workspace_id`, `employee_id`, `checkin_date`, `status` (`working` \| `no_work` \| `blocked` \| `on_leave`), `note` |
| `leave_records` | Admin-approved leave dates required before an employee can check in `on_leave` | `id`, `workspace_id`, `employee_id`, `leave_date`, `reason`, `status` (`approved` \| `revoked`), `approved_by` |
| `task_attachments` | Uploaded files linked to Supabase Storage (`task-attachments`) | `id`, `task_id`, `file_name`, `file_path`, `mime_type`, `size_bytes`, `uploaded_by`, `created_at` |
| `task_comments` | Chronological comments inside Task Detail Drawer | `id`, `task_id`, `author_id`, `body`, `created_at`, `updated_at` |
| `task_activity` | Immutable audit & activity trail (`activity_logs` view alias) | `id`, `board_id`, `task_id`, `actor_id`, `action`, `entity_type`, `field_name`, `old_value`, `new_value`, `summary`, `created_at` |
| `board_automations` | Board automation rules (status change -> move group / notify owner) | `id`, `board_id`, `name`, `trigger_type`, `trigger_config`, `action_type`, `action_config`, `is_enabled` |
| `notifications` | Real-time in-app alerts for assignments, completions, check-ins, comments & overdue tasks | `id`, `recipient_id`, `actor_id`, `task_id`, `board_id`, `kind`, `title`, `body`, `is_read`, `created_at` |
| `dashboard_widgets` | Persisted Dashboard & Reporting layout widgets | `id`, `workspace_id`, `board_id`, `widget_type`, `title`, `config`, `position`, `span` |
| `meeting_recordings` | Internal meeting recordings, transcripts & linked action items | `id`, `workspace_id`, `title`, `recorded_at`, `duration_minutes`, `participants`, `summary`, `recording_url`, `board_id` |
| `knowledge_files` | Organization knowledge documents & downloadable assets | `id`, `workspace_id`, `title`, `category`, `content`, `file_path`, `author_id`, `updated_at` |

## Strict Constraints, Triggers & Security

- **Strict Two-Role System:** `'admin' | 'employee'` enforced by PostgreSQL `CHECK` constraints, Zod schemas, API guards, and Next.js proxy middleware.
- **Five-Admin Cap Trigger (`enforce_active_admin_limit`):** Counts active admins (`role = 'admin' AND account_status = 'active' AND is_active = true`) against `workspace_settings.max_active_admins` (initially `5`). Inactive/suspended admins do not consume active slots.
- **Self-Escalation Guard (`prevent_self_role_escalation`):** Prevents non-admin sessions from modifying `role`, `account_status`, or `is_active` directly in Postgres.
- **Daily Check-In Leave Validation (`validate_daily_checkin`):** Blocks employees from setting `on_leave` unless an approved `leave_records` entry exists for `(employee_id, checkin_date)`.
- **Row Level Security (RLS):**
  - Security-definer helpers in `private` schema (`private.current_user_role()`, `private.can_access_board(uuid)`), views using `security_invoker = true`.
  - Employees can only view authorized boards, create self-assigned tasks, update own statuses/comments/attachments, and never delete tasks or boards.
  - `notifications` are strictly scoped to `recipient_id = (select auth.uid())`.
- **Realtime Publication (`supabase_realtime`):**
  - Publishes `boards`, `task_groups`, `tasks`, `task_comments`, `task_activity`, `notifications`, `dashboard_widgets`, `daily_checkins`, `leave_records`, `profiles`, and `team_invitations`.
