-- VIMI WORKSPACE — Two-Role RBAC, 5-Admin Limit, Employee Tasks, Approval & Daily Check-ins
-- Additive migration preserving existing data on live Supabase instance.

create schema if not exists private;

-- ---------------------------------------------------------------------------
-- 1. Workspace Settings & Departments
-- ---------------------------------------------------------------------------
create table if not exists public.workspace_settings (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  max_active_admins integer not null default 5 check (max_active_admins >= 1 and max_active_admins <= 50),
  checkin_deadline_time time not null default '10:30:00',
  working_days integer[] not null default '{1,2,3,4,5,6}',
  timezone text not null default 'Asia/Kolkata',
  updated_at timestamptz not null default now()
);

insert into public.workspace_settings (workspace_id, max_active_admins, checkin_deadline_time)
values ('11111111-1111-4111-8111-111111111111', 5, '10:30:00')
on conflict (workspace_id) do nothing;

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  description text not null default '',
  created_at timestamptz not null default now(),
  unique (workspace_id, name)
);

insert into public.departments (workspace_id, name, description)
values
  ('11111111-1111-4111-8111-111111111111', 'Leadership & Operations', 'Executive leadership and internal operations'),
  ('11111111-1111-4111-8111-111111111111', 'Brand & Design', 'Brand identity, packaging, decks and creative'),
  ('11111111-1111-4111-8111-111111111111', 'Digital Marketing', 'Paid social, SEO, content and campaign growth'),
  ('11111111-1111-4111-8111-111111111111', 'Events & Talent', 'Event production and celebrity management'),
  ('11111111-1111-4111-8111-111111111111', 'Production', 'Audio-visual shoots, editing and post-production')
on conflict (workspace_id, name) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Strict Two-Role System ('admin', 'employee') + Account Status
-- ---------------------------------------------------------------------------
-- Drop dependent policies temporarily before altering role column types
drop policy if exists "workspace_manage_admin" on public.workspaces;
drop policy if exists "profiles_update_self_or_admin" on public.profiles;
drop policy if exists "invitations_manage_admin_manager" on public.team_invitations;
drop policy if exists "boards_insert_admin_manager" on public.boards;
drop policy if exists "boards_update_admin_manager" on public.boards;
drop policy if exists "boards_delete_admin" on public.boards;
drop policy if exists "board_members_manage_admin_manager" on public.board_members;
drop policy if exists "groups_manage_accessible" on public.task_groups;
drop policy if exists "tasks_update_permitted" on public.tasks;
drop policy if exists "tasks_delete_admin_manager" on public.tasks;

drop function if exists private.can_access_board(uuid) cascade;
drop function if exists private.current_user_role() cascade;
drop function if exists public.can_access_board(uuid) cascade;
drop function if exists public.current_user_role() cascade;

-- Migrate profiles.role and team_invitations.role to strict ('admin', 'employee')
alter table public.profiles alter column role drop default;
alter table public.profiles alter column role type text using role::text;
update public.profiles set role = 'employee' where role in ('manager', 'member');
update public.profiles set role = 'employee' where role not in ('admin', 'employee');
alter table public.profiles alter column role set default 'employee';
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin', 'employee'));

alter table public.profiles add column if not exists account_status text not null default 'active';
alter table public.profiles drop constraint if exists profiles_account_status_check;
alter table public.profiles add constraint profiles_account_status_check
  check (account_status in ('invited', 'active', 'inactive', 'suspended'));
alter table public.profiles add column if not exists department_id uuid references public.departments(id) on delete set null;
alter table public.profiles add column if not exists joined_at timestamptz not null default now();

update public.profiles
set account_status = case when is_active then 'active' else 'inactive' end
where account_status is null or account_status not in ('invited', 'active', 'inactive', 'suspended');

alter table public.team_invitations alter column role drop default;
alter table public.team_invitations alter column role type text using role::text;
update public.team_invitations set role = 'employee' where role in ('manager', 'member');
update public.team_invitations set role = 'employee' where role not in ('admin', 'employee');
alter table public.team_invitations alter column role set default 'employee';
alter table public.team_invitations drop constraint if exists team_invitations_role_check;
alter table public.team_invitations add constraint team_invitations_role_check check (role in ('admin', 'employee'));

alter table public.team_invitations add column if not exists expires_at timestamptz not null default (now() + interval '7 days');
alter table public.team_invitations add column if not exists accepted_at timestamptz;
alter table public.team_invitations add column if not exists revoked_at timestamptz;
alter table public.team_invitations drop constraint if exists team_invitations_status_check;
alter table public.team_invitations add constraint team_invitations_status_check
  check (status in ('pending', 'accepted', 'revoked', 'expired'));

-- ---------------------------------------------------------------------------
-- 3. Task Completion, Verification, Assignees, Check-ins & Leave Records
-- ---------------------------------------------------------------------------
alter table public.tasks add column if not exists completed_at timestamptz;
alter table public.tasks add column if not exists completed_by uuid references public.profiles(id) on delete set null;
alter table public.tasks add column if not exists approval_status text not null default 'none';
alter table public.tasks drop constraint if exists tasks_approval_status_check;
alter table public.tasks add constraint tasks_approval_status_check
  check (approval_status in ('none', 'pending_review', 'approved', 'changes_requested'));
alter table public.tasks add column if not exists approved_at timestamptz;
alter table public.tasks add column if not exists approved_by uuid references public.profiles(id) on delete set null;
alter table public.tasks add column if not exists approval_note text not null default '';
alter table public.tasks add column if not exists is_employee_created boolean not null default false;

create table if not exists public.task_assignees (
  task_id uuid not null references public.tasks(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  assigned_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (task_id, profile_id)
);

create table if not exists public.leave_records (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  employee_id uuid not null references public.profiles(id) on delete cascade,
  leave_date date not null,
  reason text not null default '',
  status text not null default 'approved' check (status in ('approved', 'revoked')),
  approved_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (employee_id, leave_date)
);

create table if not exists public.daily_checkins (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  employee_id uuid not null references public.profiles(id) on delete cascade,
  checkin_date date not null default current_date,
  status text not null check (status in ('working', 'no_work', 'blocked', 'on_leave')),
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, checkin_date)
);

drop trigger if exists trg_daily_checkins_updated_at on public.daily_checkins;
create trigger trg_daily_checkins_updated_at
  before update on public.daily_checkins
  for each row execute function public.set_updated_at();

alter table public.task_activity add column if not exists entity_type text not null default 'task';
alter table public.task_activity add column if not exists metadata jsonb not null default '{}'::jsonb;

create or replace view public.activity_logs with (security_invoker = true) as
  select * from public.task_activity;

create or replace view public.invitations with (security_invoker = true) as
  select * from public.team_invitations;

-- ---------------------------------------------------------------------------
-- 4. Database-Level Security & 5-Admin Limit Triggers
-- ---------------------------------------------------------------------------
create or replace function private.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select role
      from public.profiles
      where id = (select auth.uid())
        and is_active = true
        and account_status = 'active'
    ),
    'employee'
  );
$$;

create or replace function private.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
      and is_active = true
      and account_status = 'active'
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
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.is_active = true
        and p.account_status = 'active'
    )
    and (
      private.is_active_admin()
      or exists (
        select 1 from public.board_members bm
        where bm.board_id = target_board_id and bm.profile_id = (select auth.uid())
      )
      or exists (
        select 1 from public.tasks t
        where t.board_id = target_board_id
          and (
            t.owner_id = (select auth.uid())
            or (select auth.uid()) = any(t.assignee_ids)
            or t.created_by = (select auth.uid())
          )
      )
    );
$$;

create or replace function private.enforce_active_admin_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  max_admins integer;
  active_admin_count integer;
begin
  select coalesce(
    (select max_active_admins from public.workspace_settings limit 1),
    5
  ) into max_admins;

  -- Keep is_active synced with account_status
  new.is_active := (new.account_status = 'active');

  if new.role = 'admin' and new.account_status = 'active' and new.is_active = true then
    select count(*) into active_admin_count
    from public.profiles
    where role = 'admin'
      and account_status = 'active'
      and is_active = true
      and id <> new.id;

    if active_admin_count >= max_admins then
      raise exception 'ADMIN_LIMIT_REACHED: Maximum of % active administrators allowed.', max_admins
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_active_admin_limit on public.profiles;
create trigger trg_enforce_active_admin_limit
  before insert or update on public.profiles
  for each row execute function private.enforce_active_admin_limit();

create or replace function private.prevent_self_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Allow server-side service_role / postgres trigger calls (auth.uid() is null)
  if (select auth.uid()) is null then
    return new;
  end if;

  if not private.is_active_admin() then
    if new.role <> old.role
       or new.account_status <> old.account_status
       or new.is_active <> old.is_active
       or new.email <> old.email then
      raise exception 'FORBIDDEN_ROLE_CHANGE: Employees cannot modify role or account status.'
        using errcode = 'insufficient_privilege';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_prevent_self_role_escalation on public.profiles;
create trigger trg_prevent_self_role_escalation
  before update on public.profiles
  for each row execute function private.prevent_self_role_escalation();

-- Update handle_new_user so only invited users (or first bootstrap admin) activate with their approved role
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  invited_record public.team_invitations%rowtype;
  existing_count integer;
begin
  select count(*) into existing_count from public.profiles;

  select * into invited_record
  from public.team_invitations
  where lower(email) = lower(new.email)
    and status = 'pending'
    and (expires_at is null or expires_at > now())
  order by created_at desc
  limit 1;

  if existing_count = 0 then
    insert into public.profiles (id, full_name, email, department, designation, role, account_status, is_active)
    values (
      new.id,
      coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
      new.email,
      'Leadership & Operations',
      'Workspace Admin',
      'admin',
      'active',
      true
    )
    on conflict (id) do nothing;
    return new;
  end if;

  if invited_record.id is null then
    insert into public.profiles (id, full_name, email, department, designation, role, account_status, is_active)
    values (
      new.id,
      coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
      new.email,
      'Operations',
      'Employee',
      'employee',
      'invited',
      false
    )
    on conflict (id) do nothing;
    return new;
  end if;

  insert into public.profiles (id, full_name, email, department, designation, role, account_status, is_active, joined_at)
  values (
    new.id,
    coalesce(invited_record.full_name, new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.email,
    coalesce(invited_record.department, 'Operations'),
    coalesce(invited_record.designation, 'Employee'),
    case when invited_record.role = 'admin' then 'admin' else 'employee' end,
    case when new.email_confirmed_at is not null then 'active' else 'invited' end,
    (new.email_confirmed_at is not null),
    now()
  )
  on conflict (id) do nothing;

  if new.email_confirmed_at is not null then
    update public.team_invitations
    set status = 'accepted', accepted_at = now()
    where id = invited_record.id;
  end if;

  return new;
end;
$$;

-- Enforce On-Leave check-ins require approved leave or admin actor
create or replace function private.validate_daily_checkin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'on_leave' and (select auth.uid()) is not null and not private.is_active_admin() then
    if not exists (
      select 1 from public.leave_records lr
      where lr.employee_id = new.employee_id
        and lr.leave_date = new.checkin_date
        and lr.status = 'approved'
    ) then
      raise exception 'LEAVE_APPROVAL_REQUIRED: On Leave status requires an approved leave record.'
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validate_daily_checkin on public.daily_checkins;
create trigger trg_validate_daily_checkin
  before insert or update on public.daily_checkins
  for each row execute function private.validate_daily_checkin();

-- ---------------------------------------------------------------------------
-- 5. Strict Two-Role RLS Policies
-- ---------------------------------------------------------------------------
alter table public.workspace_settings enable row level security;
alter table public.departments enable row level security;
alter table public.task_assignees enable row level security;
alter table public.leave_records enable row level security;
alter table public.daily_checkins enable row level security;

create policy "workspace_settings_select" on public.workspace_settings
  for select to authenticated using ((select auth.uid()) is not null);
create policy "workspace_settings_admin" on public.workspace_settings
  for all to authenticated using (private.is_active_admin()) with check (private.is_active_admin());

create policy "departments_select" on public.departments
  for select to authenticated using ((select auth.uid()) is not null);
create policy "departments_admin" on public.departments
  for all to authenticated using (private.is_active_admin()) with check (private.is_active_admin());

-- Workspaces & Profiles
create policy "workspace_manage_admin" on public.workspaces
  for all to authenticated using (private.is_active_admin()) with check (private.is_active_admin());

drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_permitted" on public.profiles
  for select to authenticated
  using (private.is_active_admin() or id = (select auth.uid()));

create policy "profiles_update_self_or_admin" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or private.is_active_admin())
  with check (id = (select auth.uid()) or private.is_active_admin());

-- Team invitations (Admins only)
drop policy if exists "invitations_select_auth" on public.team_invitations;
create policy "invitations_admin_only" on public.team_invitations
  for all to authenticated using (private.is_active_admin()) with check (private.is_active_admin());

-- Boards & Board Members
drop policy if exists "boards_select_accessible" on public.boards;
create policy "boards_select_accessible" on public.boards
  for select to authenticated using (private.can_access_board(id));
create policy "boards_insert_admin" on public.boards
  for insert to authenticated with check (private.is_active_admin());
create policy "boards_update_admin" on public.boards
  for update to authenticated using (private.is_active_admin()) with check (private.is_active_admin());
create policy "boards_delete_admin" on public.boards
  for delete to authenticated using (private.is_active_admin());

drop policy if exists "board_members_select_auth" on public.board_members;
create policy "board_members_select_auth" on public.board_members
  for select to authenticated using (private.is_active_admin() or profile_id = (select auth.uid()));
create policy "board_members_manage_admin" on public.board_members
  for all to authenticated using (private.is_active_admin()) with check (private.is_active_admin());

-- Groups (Admins only write; accessible users read)
drop policy if exists "groups_select_accessible" on public.task_groups;
create policy "groups_select_accessible" on public.task_groups
  for select to authenticated using (private.can_access_board(board_id));
create policy "groups_manage_admin" on public.task_groups
  for all to authenticated using (private.is_active_admin()) with check (private.is_active_admin());

-- Tasks (Employees: read/create own assigned tasks, update own tasks without reassigning others, NEVER delete)
drop policy if exists "tasks_select_accessible" on public.tasks;
create policy "tasks_select_accessible" on public.tasks
  for select to authenticated
  using (
    private.is_active_admin()
    or owner_id = (select auth.uid())
    or (select auth.uid()) = any(assignee_ids)
    or created_by = (select auth.uid())
    or exists (
      select 1 from public.board_members bm
      where bm.board_id = board_id and bm.profile_id = (select auth.uid())
    )
  );

drop policy if exists "tasks_insert_accessible" on public.tasks;
create policy "tasks_insert_role_scoped" on public.tasks
  for insert to authenticated
  with check (
    private.is_active_admin()
    or (
      owner_id = (select auth.uid())
      and created_by = (select auth.uid())
      and (assignee_ids = array[(select auth.uid())] or assignee_ids = '{}')
    )
  );

create policy "tasks_update_permitted" on public.tasks
  for update to authenticated
  using (
    private.is_active_admin()
    or owner_id = (select auth.uid())
    or (select auth.uid()) = any(assignee_ids)
    or created_by = (select auth.uid())
  )
  with check (
    private.is_active_admin()
    or (
      owner_id = (select auth.uid())
      and (assignee_ids = array[(select auth.uid())] or assignee_ids = '{}')
      and approval_status <> 'approved'
    )
  );

create policy "tasks_delete_admin" on public.tasks
  for delete to authenticated using (private.is_active_admin());

-- Task Assignees
create policy "task_assignees_select" on public.task_assignees
  for select to authenticated using (private.is_active_admin() or profile_id = (select auth.uid()));
create policy "task_assignees_admin" on public.task_assignees
  for all to authenticated using (private.is_active_admin()) with check (private.is_active_admin());

-- Attachments, Comments, Activity, Automations
drop policy if exists "attachments_rw_accessible" on public.task_attachments;
create policy "attachments_rw_accessible" on public.task_attachments
  for all to authenticated
  using (
    private.is_active_admin()
    or exists (
      select 1 from public.tasks t
      where t.id = task_id
        and (t.owner_id = (select auth.uid()) or (select auth.uid()) = any(t.assignee_ids) or t.created_by = (select auth.uid()))
    )
  )
  with check (
    private.is_active_admin()
    or exists (
      select 1 from public.tasks t
      where t.id = task_id
        and (t.owner_id = (select auth.uid()) or (select auth.uid()) = any(t.assignee_ids) or t.created_by = (select auth.uid()))
    )
  );

drop policy if exists "comments_rw_accessible" on public.task_comments;
create policy "comments_rw_accessible" on public.task_comments
  for all to authenticated
  using (
    private.is_active_admin()
    or exists (
      select 1 from public.tasks t
      where t.id = task_id
        and (t.owner_id = (select auth.uid()) or (select auth.uid()) = any(t.assignee_ids) or t.created_by = (select auth.uid()))
    )
  )
  with check (
    private.is_active_admin()
    or exists (
      select 1 from public.tasks t
      where t.id = task_id
        and (t.owner_id = (select auth.uid()) or (select auth.uid()) = any(t.assignee_ids) or t.created_by = (select auth.uid()))
    )
  );

drop policy if exists "activity_select_accessible" on public.task_activity;
create policy "activity_select_scoped" on public.task_activity
  for select to authenticated
  using (private.is_active_admin() or actor_id = (select auth.uid()));

drop policy if exists "activity_insert_accessible" on public.task_activity;
create policy "activity_insert_scoped" on public.task_activity
  for insert to authenticated
  with check (private.is_active_admin() or actor_id = (select auth.uid()));

-- Leave Records & Daily Check-ins
create policy "leave_records_select" on public.leave_records
  for select to authenticated using (private.is_active_admin() or employee_id = (select auth.uid()));
create policy "leave_records_admin" on public.leave_records
  for all to authenticated using (private.is_active_admin()) with check (private.is_active_admin());

create policy "daily_checkins_select" on public.daily_checkins
  for select to authenticated using (private.is_active_admin() or employee_id = (select auth.uid()));
create policy "daily_checkins_insert" on public.daily_checkins
  for insert to authenticated with check (private.is_active_admin() or employee_id = (select auth.uid()));
create policy "daily_checkins_update" on public.daily_checkins
  for update to authenticated
  using (private.is_active_admin() or employee_id = (select auth.uid()))
  with check (private.is_active_admin() or employee_id = (select auth.uid()));

-- Realtime publication for daily_checkins & leave_records
do $$
declare
  tbl text;
begin
  foreach tbl in array array['daily_checkins', 'leave_records', 'team_invitations', 'task_assignees'] loop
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
