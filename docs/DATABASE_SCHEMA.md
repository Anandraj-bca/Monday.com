# VIMI WORKSPACE — Database Schema & RLS Specification

Canonical SQL migration: [`supabase/migrations/202612250001_initial_vimi_workspace.sql`](../supabase/migrations/202612250001_initial_vimi_workspace.sql)  
Seed dataset: [`supabase/seed.sql`](../supabase/seed.sql)

## Core Tables

| Table | Purpose | Key Columns |
| :--- | :--- | :--- |
| `workspaces` | Single Vimi Magic organization workspace (`Main workspace`) | `id`, `name`, `slug`, `description`, `created_by`, `created_at` |
| `profiles` | Internal Vimi Magic employees (extends `auth.users`) | `id` (FK `auth.users`), `full_name`, `email`, `avatar_url`, `department`, `designation`, `role` (`admin` \| `manager` \| `member`), `is_active` |
| `team_invitations` | Employee invitation tracking & role assignment | `id`, `workspace_id`, `email`, `full_name`, `department`, `designation`, `role`, `status` (`pending` \| `accepted` \| `revoked`), `invited_by`, `token` |
| `boards` | Project & operational boards in Workspace Content | `id`, `workspace_id`, `name`, `description`, `color`, `is_favorite`, `visible_columns` (`jsonb`), `active_view` (`table` \| `kanban`), `created_by`, `position` |
| `board_members` | Board-level access for Managers and Team Members | `board_id`, `profile_id`, `board_role` (`owner` \| `editor` \| `viewer`) |
| `task_groups` | Monday-style task groups (`To-Do`, `In Progress`, `Completed`, custom) | `id`, `board_id`, `title`, `color`, `position`, `is_collapsed` |
| `tasks` | Core task items with owner, status, priority, due date & timestamps | `id`, `board_id`, `group_id`, `title`, `description`, `owner_id`, `assignee_ids` (`uuid[]`), `status`, `priority`, `due_date`, `position`, `created_by`, `updated_by`, `created_at`, `updated_at` |
| `task_attachments` | Uploaded files linked to Supabase Storage (`task-attachments`) | `id`, `task_id`, `file_name`, `file_path`, `mime_type`, `size_bytes`, `uploaded_by`, `created_at` |
| `task_comments` | Chronological comments inside Task Detail Drawer | `id`, `task_id`, `author_id`, `body`, `created_at`, `updated_at` |
| `task_activity` | Immutable chronological audit trail of task/group/status changes | `id`, `board_id`, `task_id`, `actor_id`, `action`, `field_name`, `old_value`, `new_value`, `summary`, `created_at` |
| `board_automations` | Board automation rules (status change -> move group / notify owner) | `id`, `board_id`, `name`, `trigger_type`, `trigger_config`, `action_type`, `action_config`, `is_enabled` |
| `notifications` | Real-time in-app alerts for assignments, updates, comments & overdue tasks | `id`, `recipient_id`, `actor_id`, `task_id`, `board_id`, `kind`, `title`, `body`, `is_read`, `created_at` |
| `dashboard_widgets` | Persisted Dashboard & Reporting layout widgets | `id`, `workspace_id`, `board_id`, `widget_type`, `title`, `config`, `position`, `span` |
| `meeting_recordings` | Internal meeting recordings, transcripts & linked action items | `id`, `workspace_id`, `title`, `recorded_at`, `duration_minutes`, `participants`, `summary`, `recording_url`, `board_id` |
| `knowledge_files` | Organization knowledge documents & downloadable assets | `id`, `workspace_id`, `title`, `category`, `content`, `file_path`, `author_id`, `updated_at` |

## Enums & Constraints

- `user_role`: `'admin' | 'manager' | 'member'`
- `task_status`: `'not_started' | 'working_on_it' | 'done' | 'stuck' | 'on_hold'`
- `task_priority`: `'low' | 'medium' | 'high' | 'critical'`
- `notification_kind`: `'assigned' | 'updated' | 'deadline' | 'comment' | 'overdue'`

## Security & Realtime

- **Row Level Security (RLS):**
  - Helper SQL functions `public.current_user_role()` and `public.can_access_board(board_uuid)` evaluate permissions server-side.
  - `admin` has full access across all workspace entities and team invitations.
  - `manager` can create/manage boards they belong to or created, manage groups, and manage tasks/comments/attachments.
  - `member` can view assigned boards and create/update tasks, comments, and attachments on permitted boards.
  - `notifications` are strictly scoped to `recipient_id = auth.uid()`.
- **Storage Buckets:**
  - `task-attachments` (private, authenticated signed-URL / RLS access)
  - `avatars` (public read, authenticated user write)
  - `knowledge-files` (private, authenticated workspace member access)
- **Realtime Publication (`supabase_realtime`):**
  - Publishes `boards`, `task_groups`, `tasks`, `task_comments`, `task_activity`, `notifications`, and `dashboard_widgets`.
