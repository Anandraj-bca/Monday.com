-- VIMI WORKSPACE — Three-Role Hierarchy (super_admin, admin, employee),
-- Concurrency-Safe 5-Admin Limit (excluding super_admin), Role Change Audit,
-- Super Admin Ownership Protection, and Safe Initial Ownership Migration.
-- Additive migration preserving all existing data and history.

create schema if not exists private;

-- ---------------------------------------------------------------------------
-- 1. Role Change Audit Table (Immutable)
-- ---------------------------------------------------------------------------
create table if not exists public.role_change_audit (
  id uuid primary key default gen_random_uuid(),
  actor_profile_id uuid references public.profiles(id) on delete set null,
  actor_email text not null default '',
  target_profile_id uuid references public.profiles(id) on delete set null,
  target_email text not null default '',
  action text not null,
  previous_role text,
  new_role text,
  previous_status text,
  new_status text,
  details text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_role_change_audit_created_at
  on public.role_change_audit (created_at desc);
create index if not exists idx_role_change_audit_target
  on public.role_change_audit (target_profile_id);

alter table public.role_change_audit enable row level security;

-- ---------------------------------------------------------------------------
-- 2. Extend Role Constraints to ('super_admin', 'admin', 'employee')
-- ---------------------------------------------------------------------------
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('super_admin', 'admin', 'employee'));

-- Invitations may only grant 'admin' or 'employee'; super_admin is transfer-only
alter table public.team_invitations drop constraint if exists team_invitations_role_check;
alter table public.team_invitations add constraint team_invitations_role_check
  check (role in ('admin', 'employee'));

-- ---------------------------------------------------------------------------
-- 3. Role Helper Functions & Concurrency-Safe Triggers
-- ---------------------------------------------------------------------------
create or replace function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid())
      and role = 'super_admin'
      and is_active = true
      and account_status = 'active'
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
    select 1 from public.profiles
    where id = (select auth.uid())
      and role in ('super_admin', 'admin')
      and is_active = true
      and account_status = 'active'
  );
$$;

-- Concurrency-safe 5-admin cap excluding super_admin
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
  -- Serialize concurrent admin promotions / activations
  perform pg_advisory_xact_lock(hashtext('vimi_active_admin_slot_lock'));

  select coalesce(
    (select max_active_admins from public.workspace_settings limit 1),
    5
  ) into max_admins;

  -- Keep is_active synchronized with account_status
  new.is_active := (new.account_status = 'active');

  -- Super Admin does NOT count toward the 5-admin limit
  if new.role = 'admin' and new.account_status = 'active' and new.is_active = true then
    select count(*) into active_admin_count
    from public.profiles
    where role = 'admin'
      and account_status = 'active'
      and is_active = true
      and id <> new.id;

    if active_admin_count >= max_admins then
      raise exception 'ADMIN_LIMIT_REACHED: Maximum of % active administrators allowed (excluding Super Admin).', max_admins
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;

-- Protect Super Admin account from modification by Admins/Employees and prevent sole Super Admin removal
create or replace function private.prevent_self_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  other_super_admins integer;
begin
  -- Prevent removing, demoting, or deactivating the ONLY active Super Admin
  if old.role = 'super_admin' and old.account_status = 'active' and (
    new.role <> 'super_admin' or new.account_status <> 'active'
  ) then
    select count(*) into other_super_admins
    from public.profiles
    where role = 'super_admin'
      and account_status = 'active'
      and is_active = true
      and id <> old.id;

    if other_super_admins = 0 then
      raise exception 'SOLE_SUPER_ADMIN_PROTECTED: Cannot remove, suspend, or demote the sole active Super Admin.'
        using errcode = 'check_violation';
    end if;
  end if;

  -- Allow server-side service_role / postgres trigger calls (auth.uid() is null)
  if (select auth.uid()) is null then
    return new;
  end if;

  -- Non-Super-Admins cannot modify a Super Admin or promote anyone to Admin/Super Admin
  if not private.is_super_admin() then
    if old.role = 'super_admin' or new.role = 'super_admin' then
      raise exception 'FORBIDDEN_SUPER_ADMIN_CHANGE: Only the Super Admin can modify Super Admin privileges.'
        using errcode = 'insufficient_privilege';
    end if;

    if not private.is_active_admin() then
      if new.role <> old.role
         or new.account_status <> old.account_status
         or new.is_active <> old.is_active
         or new.email <> old.email then
        raise exception 'FORBIDDEN_ROLE_CHANGE: Employees cannot modify role or account status.'
          using errcode = 'insufficient_privilege';
      end if;
    elsif new.role = 'admin' and old.role <> 'admin' then
      raise exception 'FORBIDDEN_ADMIN_PROMOTION: Only the Super Admin can promote users to Admin.'
        using errcode = 'insufficient_privilege';
    end if;
  end if;

  return new;
end;
$$;

-- Ensure handle_new_user keeps invited profiles in 'invited' state until email is confirmed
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
      'Super Admin',
      'super_admin',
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

-- ---------------------------------------------------------------------------
-- 4. RLS Policies for role_change_audit & workspace_settings
-- ---------------------------------------------------------------------------
drop policy if exists "role_audit_select_admins" on public.role_change_audit;
create policy "role_audit_select_admins" on public.role_change_audit
  for select to authenticated
  using (private.is_super_admin() or private.is_active_admin());

drop policy if exists "workspace_settings_manage_super_admin" on public.workspace_settings;
create policy "workspace_settings_manage_super_admin" on public.workspace_settings
  for all to authenticated
  using (private.is_super_admin())
  with check (private.is_super_admin());

-- ---------------------------------------------------------------------------
-- 5. Safe Initial Ownership Migration: anand.connectspvt@gmail.com -> super_admin
--    Demotes previous admin (vimi@magic.in) to active employee ONLY after
--    verifying anand.connectspvt@gmail.com is confirmed and promoted.
--    Preserves all accounts, tasks, comments, and activity logs.
-- ---------------------------------------------------------------------------
do $$
declare
  new_owner_id uuid;
  new_owner_confirmed timestamptz;
  old_admin record;
  any_board_id uuid;
begin
  select p.id, u.email_confirmed_at
  into new_owner_id, new_owner_confirmed
  from public.profiles p
  join auth.users u on u.id = p.id
  where lower(p.email) = 'anand.connectspvt@gmail.com'
  limit 1;

  select id into any_board_id from public.boards limit 1;

  if new_owner_id is not null and new_owner_confirmed is not null then
    -- Promote anand.connectspvt@gmail.com to Super Admin
    update public.profiles
    set role = 'super_admin',
        account_status = 'active',
        is_active = true,
        designation = 'Super Admin'
    where id = new_owner_id
      and role <> 'super_admin';

    if found then
      insert into public.role_change_audit (
        actor_profile_id, actor_email, target_profile_id, target_email,
        action, previous_role, new_role, previous_status, new_status, details
      ) values (
        new_owner_id, 'anand.connectspvt@gmail.com', new_owner_id, 'anand.connectspvt@gmail.com',
        'super_admin_established', 'admin', 'super_admin', 'active', 'active',
        'Established anand.connectspvt@gmail.com as initial Super Admin owner'
      );

      if any_board_id is not null then
        insert into public.task_activity (
          board_id, actor_id, action, entity_type, field_name, old_value, new_value, summary
        ) values (
          any_board_id, new_owner_id, 'super_admin_established', 'profile', 'role', 'admin', 'super_admin',
          'Established anand.connectspvt@gmail.com as initial Super Admin owner'
        );
      end if;
    end if;

    -- Safely revoke previous admin privileges on vimi@magic.in (preserving account & history)
    for old_admin in
      select id, email, role, account_status
      from public.profiles
      where lower(email) = 'vimi@magic.in'
        and role = 'admin'
    loop
      update public.profiles
      set role = 'employee',
          designation = case when designation = 'Workspace Admin' then 'Team Member' else designation end
      where id = old_admin.id;

      insert into public.role_change_audit (
        actor_profile_id, actor_email, target_profile_id, target_email,
        action, previous_role, new_role, previous_status, new_status, details
      ) values (
        new_owner_id, 'anand.connectspvt@gmail.com', old_admin.id, old_admin.email,
        'legacy_admin_revoked', old_admin.role, 'employee', old_admin.account_status, old_admin.account_status,
        'Converted legacy admin account vimi@magic.in to employee after Super Admin verification (data preserved)'
      );

      if any_board_id is not null then
        insert into public.task_activity (
          board_id, actor_id, action, entity_type, field_name, old_value, new_value, summary
        ) values (
          any_board_id, new_owner_id, 'legacy_admin_revoked', 'profile', 'role', 'admin', 'employee',
          'Converted legacy admin vimi@magic.in to employee after Super Admin verification'
        );
      end if;
    end loop;
  end if;
end $$;
