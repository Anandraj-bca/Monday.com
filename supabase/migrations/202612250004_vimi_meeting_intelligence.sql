-- VIMI MEETING INTELLIGENCE
-- Adds full AI meeting intelligence tables, private storage bucket,
-- indexes, constraints, Realtime, and strict three-role RLS policies.
-- Additive migration preserving existing public.meeting_recordings rows.

-- 1. Core Meetings Table
create table if not exists public.meetings (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  board_id uuid references public.boards(id) on delete set null,
  title text not null,
  description text not null default '',
  platform text not null default 'in_person'
    check (platform in ('google_meet', 'zoom', 'microsoft_teams', 'in_person', 'upload')),
  status text not null default 'uploaded'
    check (status in ('scheduled', 'recording', 'uploaded', 'processing', 'ready', 'failed', 'archived')),
  scheduled_at timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  consent_confirmed boolean not null default false,
  consent_note text not null default '',
  visibility text not null default 'participants'
    check (visibility in ('private', 'participants', 'admins', 'organization')),
  retention_days integer not null default 365 check (retention_days >= 7 and retention_days <= 3650),
  external_meeting_id text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_meetings_workspace_created
  on public.meetings (workspace_id, created_at desc);
create index if not exists idx_meetings_status on public.meetings (status);
create index if not exists idx_meetings_created_by on public.meetings (created_by);

-- 2. Meeting Participants
create table if not exists public.meeting_participants (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  profile_id uuid references public.profiles(id) on delete set null,
  display_name text not null,
  email text not null default '',
  speaker_label text,
  role_in_meeting text not null default 'participant'
    check (role_in_meeting in ('host', 'participant', 'guest')),
  consent_given boolean not null default false,
  joined_at timestamptz not null default now()
);

create index if not exists idx_meeting_participants_meeting
  on public.meeting_participants (meeting_id);
create index if not exists idx_meeting_participants_profile
  on public.meeting_participants (profile_id);

-- 3. Meeting Integrations (No plaintext secrets stored here)
create table if not exists public.meeting_integrations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  provider text not null
    check (provider in ('google_meet', 'zoom', 'microsoft_teams')),
  status text not null default 'not_configured'
    check (status in ('not_configured', 'connected', 'error', 'disabled')),
  account_email text not null default '',
  scopes text[] not null default '{}',
  config_metadata jsonb not null default '{}'::jsonb,
  last_synced_at timestamptz,
  connected_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (workspace_id, provider)
);

-- 4. Extend existing meeting_recordings table safely
alter table public.meeting_recordings
  add column if not exists meeting_id uuid references public.meetings(id) on delete cascade;
alter table public.meeting_recordings
  add column if not exists storage_bucket text not null default 'meeting-recordings';
alter table public.meeting_recordings
  add column if not exists storage_path text;
alter table public.meeting_recordings
  add column if not exists mime_type text not null default 'audio/webm';
alter table public.meeting_recordings
  add column if not exists size_bytes bigint not null default 0;
alter table public.meeting_recordings
  add column if not exists is_private boolean not null default true;
alter table public.meeting_recordings
  add column if not exists uploaded_by uuid references public.profiles(id) on delete set null;
alter table public.meeting_recordings
  add column if not exists retention_until timestamptz;

create index if not exists idx_meeting_recordings_meeting
  on public.meeting_recordings (meeting_id);

-- 5. Meeting Transcripts & Timestamped Segments
create table if not exists public.meeting_transcripts (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade unique,
  language text not null default 'en',
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'ready', 'failed')),
  full_text text not null default '',
  source_engine text not null default 'gemini',
  edited_by uuid references public.profiles(id) on delete set null,
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.transcript_segments (
  id uuid primary key default gen_random_uuid(),
  transcript_id uuid not null references public.meeting_transcripts(id) on delete cascade,
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  segment_index integer not null default 0,
  speaker_label text not null default 'Speaker 1',
  speaker_profile_id uuid references public.profiles(id) on delete set null,
  speaker_verified boolean not null default false,
  start_ms integer not null default 0 check (start_ms >= 0),
  end_ms integer not null default 0 check (end_ms >= 0),
  text text not null,
  confidence real,
  created_at timestamptz not null default now()
);

create index if not exists idx_transcript_segments_meeting
  on public.transcript_segments (meeting_id, segment_index);

-- 6. AI Meeting Summaries
create table if not exists public.meeting_summaries (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade unique,
  executive_summary text not null default '',
  discussion_topics jsonb not null default '[]'::jsonb,
  key_points jsonb not null default '[]'::jsonb,
  unresolved_questions jsonb not null default '[]'::jsonb,
  follow_up_recommendations jsonb not null default '[]'::jsonb,
  model_used text not null default 'gemini-3.5-flash-lite',
  generated_at timestamptz not null default now()
);

-- 7. Meeting Decisions
create table if not exists public.meeting_decisions (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  statement text not null,
  source_segment_ids uuid[] not null default '{}',
  confidence_label text not null default 'ai_suggested'
    check (confidence_label in ('confirmed', 'ai_suggested')),
  status text not null default 'active'
    check (status in ('active', 'unresolved', 'superseded')),
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_meeting_decisions_meeting
  on public.meeting_decisions (meeting_id);

-- 8. Meeting Action Items (Require Admin / Super Admin Approval for Task Creation)
create table if not exists public.meeting_action_items (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  title text not null,
  description text not null default '',
  suggested_owner_id uuid references public.profiles(id) on delete set null,
  suggested_owner_name text not null default '',
  suggested_priority text not null default 'medium'
    check (suggested_priority in ('low', 'medium', 'high', 'critical')),
  suggested_due_date date,
  source_segment_ids uuid[] not null default '{}',
  confidence_label text not null default 'ai_suggested'
    check (confidence_label in ('confirmed', 'ai_suggested')),
  approval_status text not null default 'pending'
    check (approval_status in ('pending', 'approved', 'rejected')),
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  linked_task_id uuid references public.tasks(id) on delete set null,
  board_id uuid references public.boards(id) on delete set null,
  group_id uuid references public.task_groups(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_meeting_action_items_meeting
  on public.meeting_action_items (meeting_id);
create index if not exists idx_meeting_action_items_status
  on public.meeting_action_items (approval_status);

-- 9. Background Processing Jobs Queue
create table if not exists public.meeting_processing_jobs (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  recording_id uuid references public.meeting_recordings(id) on delete set null,
  job_type text not null
    check (job_type in ('extract_audio', 'transcribe', 'summarize', 'extract_insights')),
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'completed', 'failed')),
  attempts integer not null default 0,
  max_attempts integer not null default 3,
  error_message text,
  payload jsonb not null default '{}'::jsonb,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_meeting_jobs_status
  on public.meeting_processing_jobs (status, created_at);

-- 10. Meeting Permissions
create table if not exists public.meeting_permissions (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  access_level text not null default 'viewer'
    check (access_level in ('viewer', 'editor', 'owner')),
  granted_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (meeting_id, profile_id)
);

-- 11. Meeting Audit Logs
create table if not exists public.meeting_audit_logs (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid references public.meetings(id) on delete set null,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  details text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_meeting_audit_meeting
  on public.meeting_audit_logs (meeting_id, created_at desc);

-- 12. Private Storage Bucket for Meeting Recordings
insert into storage.buckets (id, name, public)
values ('meeting-recordings', 'meeting-recordings', false)
on conflict (id) do nothing;

-- Helper function: can current user view a meeting?
create or replace function private.can_access_meeting(target_meeting_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    private.is_super_admin()
    or exists (
      select 1 from public.meetings m
      where m.id = target_meeting_id
        and (
          m.created_by = (select auth.uid())
          or m.visibility = 'organization'
          or (m.visibility = 'admins' and private.is_active_admin())
          or (
            private.is_active_admin() and m.visibility <> 'private'
          )
          or exists (
            select 1 from public.meeting_participants mp
            where mp.meeting_id = m.id and mp.profile_id = (select auth.uid())
          )
          or exists (
            select 1 from public.meeting_permissions perm
            where perm.meeting_id = m.id and perm.profile_id = (select auth.uid())
          )
        )
    );
$$;

-- Enable RLS on all meeting tables
alter table public.meetings enable row level security;
alter table public.meeting_participants enable row level security;
alter table public.meeting_integrations enable row level security;
alter table public.meeting_transcripts enable row level security;
alter table public.transcript_segments enable row level security;
alter table public.meeting_summaries enable row level security;
alter table public.meeting_decisions enable row level security;
alter table public.meeting_action_items enable row level security;
alter table public.meeting_processing_jobs enable row level security;
alter table public.meeting_permissions enable row level security;
alter table public.meeting_audit_logs enable row level security;

-- Meetings RLS
create policy "meetings_select_authorized" on public.meetings
  for select to authenticated using (private.can_access_meeting(id));
create policy "meetings_insert_auth" on public.meetings
  for insert to authenticated with check ((select auth.uid()) is not null and created_by = (select auth.uid()));
create policy "meetings_update_authorized" on public.meetings
  for update to authenticated using (private.is_active_admin() or created_by = (select auth.uid()));
create policy "meetings_delete_owner_or_super" on public.meetings
  for delete to authenticated using (private.is_super_admin() or created_by = (select auth.uid()));

-- Related tables RLS
create policy "mpart_select" on public.meeting_participants
  for select to authenticated using (private.can_access_meeting(meeting_id));
create policy "mpart_manage" on public.meeting_participants
  for all to authenticated using (private.is_active_admin() or private.can_access_meeting(meeting_id));

create policy "mint_select_admins" on public.meeting_integrations
  for select to authenticated using (private.is_active_admin());
create policy "mint_manage_super" on public.meeting_integrations
  for all to authenticated using (private.is_super_admin()) with check (private.is_super_admin());

create policy "mtrans_select" on public.meeting_transcripts
  for select to authenticated using (private.can_access_meeting(meeting_id));
create policy "mseg_select" on public.transcript_segments
  for select to authenticated using (private.can_access_meeting(meeting_id));
create policy "msum_select" on public.meeting_summaries
  for select to authenticated using (private.can_access_meeting(meeting_id));
create policy "mdec_select" on public.meeting_decisions
  for select to authenticated using (private.can_access_meeting(meeting_id));
create policy "mact_select" on public.meeting_action_items
  for select to authenticated using (
    private.can_access_meeting(meeting_id) or suggested_owner_id = (select auth.uid())
  );
create policy "mjob_select" on public.meeting_processing_jobs
  for select to authenticated using (private.can_access_meeting(meeting_id));
create policy "mperm_select" on public.meeting_permissions
  for select to authenticated using (private.is_active_admin() or profile_id = (select auth.uid()));
create policy "maudit_select" on public.meeting_audit_logs
  for select to authenticated using (private.is_super_admin() or (meeting_id is not null and private.is_active_admin()));

-- Realtime publication
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'meetings',
    'meeting_transcripts',
    'meeting_summaries',
    'meeting_action_items',
    'meeting_processing_jobs'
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
