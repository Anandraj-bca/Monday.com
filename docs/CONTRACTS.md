# VIMI WORKSPACE — Service, API & Component Contracts

## 1. API Routes (`app/api/**`)

| Endpoint | Method(s) | Purpose | Validation / Auth |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | Reports database mode (`supabase` \| `local-store`), Supabase configuration status, and AI provider readiness | Public health metadata (no secrets returned) |
| `/api/workspace-state` | `GET`, `POST`, `PATCH`, `DELETE` | Full CRUD persistence endpoint for local workspace mode when Supabase env vars are not yet provisioned; validates payloads via Zod | `lib/validations/schemas.ts` |
| `/api/boards` | `GET`, `POST`, `PATCH`, `DELETE` | Board creation, rename, favorite toggle, column visibility update, and deletion | Authenticated user (or local dev workspace session) + Zod |
| `/api/tasks` | `GET`, `POST`, `PATCH`, `DELETE` | Task create/edit/move/delete, triggers automation rules (`When status changes to Done -> move to Completed`), writes activity & notifications | Zod + role checks |
| `/api/ai` | `GET`, `POST` | Checks `GEMINI_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` and executes practical actions (`task_summary`, `daily_work`, `overdue_analysis`, `workload_insights`, `task_creation`, `progress_summary`, `search_assistance`, `freeform`). Returns `{ configured: false }` if no key is set | Server-side only; never exposes API keys |
| `/api/uploads` | `POST`, `GET` | Uploads task attachments / knowledge files to Supabase Storage (or local `.vimi-data/uploads` in unconfigured local mode) | File size & MIME checks |
| `/api/auth/callback` | `GET` | Exchanges Supabase OAuth / email confirmation code for session cookies | `@supabase/ssr` |

## 2. Core TypeScript Interfaces (`types/domain.ts`)

- `WorkspaceState`: `{ workspace, profiles, invitations, boards, groups, tasks, attachments, comments, activities, automations, notifications, widgets, meetings, knowledgeFiles, currentUserId, mode }`
- `BoardViewMode`: `'table' | 'kanban'`
- `TaskFilterState`: `{ search, personId, status, priority, groupId, dueFilter, sortBy, sortDir }`
- `DashboardMetrics`: `{ total, inProgress, stuck, done, notStarted, onHold, statusBreakdown, ownerBreakdown, priorityBreakdown, dueDateBreakdown, overdueTasks, upcomingDeadlines, teamWorkload }`

## 3. UI Component Contracts

- `BoardHeader`: Receives active `Board`, handlers for rename, delete, toggle favorite, AI suggestions modal, automations drawer, invite modal, share link copy.
- `BoardTable`: Renders Monday-style grouped tables (`GroupSection`) with colored left stripe, inline task creation (`+ Add task`), inline title editing, full-bleed colored `StatusCell` dropdown, `OwnerCell` multi/single avatar picker, `DueDateCell` with overdue indicator + Done strikethrough, `LastUpdatedCell`, `FilesCell`, optional `PriorityCell`, and bottom `GroupSummaryRow` (proportional status color bar + date range pill).
- `KanbanBoard`: Consumes the exact same filtered/sorted `tasks` list, supports HTML5 drag-and-drop across status columns (`Not Started`, `Working on it`, `Done`, `Stuck`, `On Hold`), immediately updating task status & group automations in sync with `BoardTable` and `Dashboard`.
- `TaskDetailDrawer`: Slide-over right drawer showing editable title, description, owner, status, priority, due date, timestamps, file attachments (upload/download/delete), live comments, and chronological activity feed.
- `DashboardReporting`: Computes every KPI card, Pie/Doughnut chart, Bar chart, Priority chart, Due Date chart, Overdue list, Upcoming deadlines, Recent activity, and Team workload directly from `computeDashboardMetrics(boards, tasks, profiles, filters)`.
- `AiAssistantPanel`: Floating bottom pill (`Ask, create, analyze`) & `Sidekick` trigger opening the assistant panel with quick prompt chips and natural-language query input; explicitly shows setup guidance when unconfigured.
