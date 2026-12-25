-- VIMI WORKSPACE — Initial PostgreSQL Schema, RLS, Triggers, Storage & Realtime
-- Organization: Vimi Magic (Single-tenant internal workspace)

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1. Enums
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.user_role as enum ('admin', 'manager', 'member');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.task_status as enum ('not_started', 'working_on_it', 'done', 'stuck', 'on_hold');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.task_priority as enum ('low', 'medium', 'high', 'critical');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.board_view_mode as enum ('table', 'kanban');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.notification_kind as enum ('assigned', 'updated', 'deadline', 'comment', 'overdue');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------
create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text not null default '',
  created_by uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  avatar_url text,
  avatar_color text not null default '#0073ea',
  department text not null default 'Operations',
  designation text not null default 'Team Member',
  role public.user_role not null default 'member',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.team_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null,
  full_name text not null,
  department text not null default 'Operations',
  designation text not null default 'Team Member',
  role public.user_role not null default 'member',
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked')),
  invited_by uuid references public.profiles(id) on delete set null,
  token uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  unique (workspace_id, email)
);

create table if not exists public.boards (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  description text not null default '',
  color text not null default '#0073ea',
  is_favorite boolean not null default false,
  active_view public.board_view_mode not null default 'table',
  visible_columns jsonb not null default '["owner","status","dueDate","lastUpdated","files"]'::jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.board_members (
  board_id uuid not null references public.boards(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  board_role text not null default 'editor' check (board_role in ('owner', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (board_id, profile_id)
);

create table if not exists public.task_groups (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards(id) on delete cascade,
  title text not null,
  color text not null default '#0073ea',
  position integer not null default 0,
  is_collapsed boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards(id) on delete cascade,
  group_id uuid not null references public.task_groups(id) on delete cascade,
  title text not null,
  description text not null default '',
  owner_id uuid references public.profiles(id) on delete set null,
  assignee_ids uuid[] not null default '{}',
  status public.task_status not null default 'not_started',
  priority public.task_priority not null default 'medium',
  due_date date,
  position integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.task_attachments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  file_name text not null,
  file_path text not null,
  mime_type text not null default 'application/octet-stream',
  size_bytes bigint not null default 0,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.task_activity (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  field_name text,
  old_value text,
  new_value text,
  summary text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.board_automations (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards(id) on delete cascade,
  name text not null,
  trigger_type text not null check (trigger_type in ('status_changed', 'task_created', 'task_overdue')),
  trigger_status public.task_status,
  action_type text not null check (action_type in ('move_to_group', 'notify_owner', 'set_priority')),
  target_group_title text,
  is_enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  task_id uuid references public.tasks(id) on delete cascade,
  board_id uuid references public.boards(id) on delete cascade,
  kind public.notification_kind not null,
  title text not null,
  body text not null default '',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.dashboard_widgets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  board_id uuid references public.boards(id) on delete set null,
  widget_type text not null,
  title text not null,
  span integer not null default 1 check (span in (1, 2, 4)),
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.meeting_recordings (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  board_id uuid references public.boards(id) on delete set null,
  title text not null,
  recorded_at timestamptz not null default now(),
  duration_minutes integer not null default 30,
  participants text[] not null default '{}',
  summary text not null default '',
  action_items text[] not null default '{}',
  recording_url text
);

create table if not exists public.knowledge_files (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text not null,
  category text not null default 'General',
  content text not null default '',
  file_name text,
  file_path text,
  author_id uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 3. Indexes
-- ---------------------------------------------------------------------------
create index if not exists idx_boards_workspace on public.boards(workspace_id, position);
create index if not exists idx_groups_board on public.task_groups(board_id, position);
create index if not exists idx_tasks_board_group on public.tasks(board_id, group_id, position);
create index if not exists idx_tasks_owner on public.tasks(owner_id);
create index if not exists idx_tasks_status on public.tasks(status);
create index if not exists idx_tasks_due_date on public.tasks(due_date);
create index if not exists idx_comments_task on public.task_comments(task_id, created_at);
create index if not exists idx_activity_board_task on public.task_activity(board_id, task_id, created_at desc);
create index if not exists idx_notifications_recipient_unread on public.notifications(recipient_id, is_read, created_at desc);

-- ---------------------------------------------------------------------------
-- 4. Triggers & Helper Functions
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_boards_updated_at on public.boards;
create trigger trg_boards_updated_at
  before update on public.boards
  for each row execute function public.set_updated_at();

drop trigger if exists trg_tasks_updated_at on public.tasks;
create trigger trg_tasks_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

drop trigger if exists trg_knowledge_updated_at on public.knowledge_files;
create trigger trg_knowledge_updated_at
  before update on public.knowledge_files
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  invited_record public.team_invitations%rowtype;
begin
  select * into invited_record
  from public.team_invitations
  where lower(email) = lower(new.email)
    and status = 'pending'
  limit 1;

  insert into public.profiles (id, full_name, email, department, designation, role)
  values (
    new.id,
    coalesce(invited_record.full_name, new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.email,
    coalesce(invited_record.department, 'Operations'),
    coalesce(invited_record.designation, 'Team Member'),
    coalesce(invited_record.role, 'member')
  )
  on conflict (id) do nothing;

  if invited_record.id is not null then
    update public.team_invitations set status = 'accepted' where id = invited_record.id;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create schema if not exists private;

create or replace function private.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select role from public.profiles where id = (select auth.uid()) and is_active = true),
    'member'::public.user_role
  );
$$;

create or replace function private.can_access_board(target_board_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    (select auth.uid()) is not null
    and (
      private.current_user_role() = 'admin'
      or exists (
        select 1 from public.boards b
        where b.id = target_board_id and b.created_by = (select auth.uid())
      )
      or exists (
        select 1 from public.board_members bm
        where bm.board_id = target_board_id and bm.profile_id = (select auth.uid())
      )
      or not exists (
        select 1 from public.board_members bm
        where bm.board_id = target_board_id
      )
    );
$$;

-- ---------------------------------------------------------------------------
-- 5. Row Level Security (RLS)
-- ---------------------------------------------------------------------------
alter table public.workspaces enable row level security;
alter table public.profiles enable row level security;
alter table public.team_invitations enable row level security;
alter table public.boards enable row level security;
alter table public.board_members enable row level security;
alter table public.task_groups enable row level security;
alter table public.tasks enable row level security;
alter table public.task_attachments enable row level security;
alter table public.task_comments enable row level security;
alter table public.task_activity enable row level security;
alter table public.board_automations enable row level security;
alter table public.notifications enable row level security;
alter table public.dashboard_widgets enable row level security;
alter table public.meeting_recordings enable row level security;
alter table public.knowledge_files enable row level security;

-- Workspaces & Profiles
create policy "workspace_select_authenticated" on public.workspaces
  for select to authenticated using ((select auth.uid()) is not null);

create policy "workspace_manage_admin" on public.workspaces
  for all to authenticated using (private.current_user_role() = 'admin')
  with check (private.current_user_role() = 'admin');

create policy "profiles_select_authenticated" on public.profiles
  for select to authenticated using ((select auth.uid()) is not null);

create policy "profiles_update_self_or_admin" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or private.current_user_role() = 'admin')
  with check (id = (select auth.uid()) or private.current_user_role() = 'admin');

-- Team invitations
create policy "invitations_select_auth" on public.team_invitations
  for select to authenticated using ((select auth.uid()) is not null);

create policy "invitations_manage_admin_manager" on public.team_invitations
  for all to authenticated
  using (private.current_user_role() in ('admin', 'manager'))
  with check (private.current_user_role() in ('admin', 'manager'));

-- Boards & Board Members
create policy "boards_select_accessible" on public.boards
  for select to authenticated using (private.can_access_board(id));

create policy "boards_insert_admin_manager" on public.boards
  for insert to authenticated
  with check (private.current_user_role() in ('admin', 'manager'));

create policy "boards_update_admin_manager" on public.boards
  for update to authenticated
  using (private.can_access_board(id) and private.current_user_role() in ('admin', 'manager'))
  with check (private.can_access_board(id) and private.current_user_role() in ('admin', 'manager'));

create policy "boards_delete_admin" on public.boards
  for delete to authenticated
  using (private.current_user_role() = 'admin' or created_by = (select auth.uid()));

create policy "board_members_select_auth" on public.board_members
  for select to authenticated using (private.can_access_board(board_id));

create policy "board_members_manage_admin_manager" on public.board_members
  for all to authenticated
  using (private.current_user_role() in ('admin', 'manager'))
  with check (private.current_user_role() in ('admin', 'manager'));

-- Groups
create policy "groups_select_accessible" on public.task_groups
  for select to authenticated using (private.can_access_board(board_id));

create policy "groups_manage_accessible" on public.task_groups
  for all to authenticated
  using (private.can_access_board(board_id) and private.current_user_role() in ('admin', 'manager'))
  with check (private.can_access_board(board_id) and private.current_user_role() in ('admin', 'manager'));

-- Tasks
create policy "tasks_select_accessible" on public.tasks
  for select to authenticated using (private.can_access_board(board_id));

create policy "tasks_insert_accessible" on public.tasks
  for insert to authenticated
  with check (private.can_access_board(board_id));

create policy "tasks_update_permitted" on public.tasks
  for update to authenticated
  using (
    private.can_access_board(board_id)
    and (
      private.current_user_role() in ('admin', 'manager')
      or owner_id = (select auth.uid())
      or (select auth.uid()) = any(assignee_ids)
      or created_by = (select auth.uid())
    )
  )
  with check (private.can_access_board(board_id));

create policy "tasks_delete_admin_manager" on public.tasks
  for delete to authenticated
  using (private.can_access_board(board_id) and private.current_user_role() in ('admin', 'manager'));

-- Attachments, Comments, Activity, Automations
create policy "attachments_rw_accessible" on public.task_attachments
  for all to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id and private.can_access_board(t.board_id)))
  with check (exists (select 1 from public.tasks t where t.id = task_id and private.can_access_board(t.board_id)));

create policy "comments_rw_accessible" on public.task_comments
  for all to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id and private.can_access_board(t.board_id)))
  with check (exists (select 1 from public.tasks t where t.id = task_id and private.can_access_board(t.board_id)));

create policy "activity_select_accessible" on public.task_activity
  for select to authenticated using (private.can_access_board(board_id));

create policy "activity_insert_accessible" on public.task_activity
  for insert to authenticated with check (private.can_access_board(board_id));

create policy "automations_rw_accessible" on public.board_automations
  for all to authenticated
  using (private.can_access_board(board_id))
  with check (private.can_access_board(board_id));

-- Notifications (strictly recipient scoped)
create policy "notifications_select_own" on public.notifications
  for select to authenticated using (recipient_id = (select auth.uid()));

create policy "notifications_insert_auth" on public.notifications
  for insert to authenticated
  with check ((select auth.uid()) is not null and (actor_id is null or actor_id = (select auth.uid())));

create policy "notifications_update_own" on public.notifications
  for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

-- Dashboard widgets, Meetings, Knowledge Files
create policy "widgets_rw_auth" on public.dashboard_widgets
  for all to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

create policy "meetings_rw_auth" on public.meeting_recordings
  for all to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

create policy "knowledge_rw_auth" on public.knowledge_files
  for all to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

-- ---------------------------------------------------------------------------
-- 6. Storage Buckets & Policies
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values
  ('task-attachments', 'task-attachments', false),
  ('avatars', 'avatars', true),
  ('knowledge-files', 'knowledge-files', false)
on conflict (id) do nothing;

create policy "storage_task_attachments_auth" on storage.objects
  for all to authenticated
  using (bucket_id = 'task-attachments')
  with check (bucket_id = 'task-attachments');

create policy "storage_knowledge_files_auth" on storage.objects
  for all to authenticated
  using (bucket_id = 'knowledge-files')
  with check (bucket_id = 'knowledge-files');

create policy "storage_avatars_read_all" on storage.objects
  for select to public
  using (bucket_id = 'avatars');

create policy "storage_avatars_write_auth" on storage.objects
  for all to authenticated
  using (bucket_id = 'avatars')
  with check (bucket_id = 'avatars');

-- ---------------------------------------------------------------------------
-- 7. Realtime Publication
-- ---------------------------------------------------------------------------
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'boards',
    'task_groups',
    'tasks',
    'task_comments',
    'task_activity',
    'notifications',
    'dashboard_widgets'
  ] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;
