-- VIMI WORKSPACE — Seed Data for Vimi Magic Internal Operations

insert into public.workspaces (id, name, slug, description)
values (
  '11111111-1111-4111-8111-111111111111',
  'Main workspace',
  'main-workspace',
  'Primary internal operations workspace for Vimi Magic.'
)
on conflict (id) do nothing;

insert into public.boards (id, workspace_id, name, description, color, is_favorite, active_view, position)
values
  (
    '22222222-2222-4222-8222-222222222221',
    '11111111-1111-4111-8111-111111111111',
    'board',
    'Core operations & sprint execution board for Vimi Magic campaigns and client deliverables.',
    '#0073ea',
    true,
    'table',
    0
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    '11111111-1111-4111-8111-111111111111',
    'Brand & Events Pipeline',
    'Track branding decks, celebrity shoots, and upcoming launch events.',
    '#00c875',
    false,
    'table',
    1
  )
on conflict (id) do nothing;

insert into public.task_groups (id, board_id, title, color, position, is_collapsed)
values
  ('33333333-3333-4333-8333-333333333301', '22222222-2222-4222-8222-222222222221', 'To-Do', '#0073ea', 0, false),
  ('33333333-3333-4333-8333-333333333302', '22222222-2222-4222-8222-222222222221', 'In Progress', '#fdab3d', 1, false),
  ('33333333-3333-4333-8333-333333333303', '22222222-2222-4222-8222-222222222221', 'Completed', '#00c875', 2, false),
  ('33333333-3333-4333-8333-333333333304', '22222222-2222-4222-8222-222222222222', 'To-Do', '#0073ea', 0, false),
  ('33333333-3333-4333-8333-333333333305', '22222222-2222-4222-8222-222222222222', 'In Progress', '#fdab3d', 1, false),
  ('33333333-3333-4333-8333-333333333306', '22222222-2222-4222-8222-222222222222', 'Completed', '#00c875', 2, false)
on conflict (id) do nothing;

insert into public.tasks (id, board_id, group_id, title, description, status, priority, due_date, position)
values
  (
    '44444444-4444-4444-8444-444444444401',
    '22222222-2222-4222-8222-222222222221',
    '33333333-3333-4333-8333-333333333301',
    'Task 1',
    'Finalize Q1 social campaign creative calendar and coordinate sign-off with design lead.',
    'working_on_it',
    'high',
    current_date - interval '1 day',
    0
  ),
  (
    '44444444-4444-4444-8444-444444444402',
    '22222222-2222-4222-8222-222222222221',
    '33333333-3333-4333-8333-333333333301',
    'Task 2',
    'Approve Aqua Splash brand guidelines deck and distribute PDF export to team.',
    'done',
    'medium',
    current_date,
    1
  ),
  (
    '44444444-4444-4444-8444-444444444403',
    '22222222-2222-4222-8222-222222222221',
    '33333333-3333-4333-8333-333333333301',
    'Task 3',
    'Resolve vendor venue sound check clearance for client launch showcase.',
    'stuck',
    'critical',
    current_date + interval '1 day',
    2
  )
on conflict (id) do nothing;

insert into public.board_automations (id, board_id, name, trigger_type, trigger_status, action_type, target_group_title, is_enabled)
values
  (
    '55555555-5555-4555-8555-555555555501',
    '22222222-2222-4222-8222-222222222221',
    'When status changes to Done, move item to Completed',
    'status_changed',
    'done',
    'move_to_group',
    'Completed',
    false
  ),
  (
    '55555555-5555-4555-8555-555555555502',
    '22222222-2222-4222-8222-222222222221',
    'When status changes to Stuck, notify task owner',
    'status_changed',
    'stuck',
    'notify_owner',
    null,
    true
  )
on conflict (id) do nothing;

insert into public.dashboard_widgets (id, workspace_id, board_id, widget_type, title, span, position)
values
  ('66666666-6666-4666-8666-666666666601', '11111111-1111-4111-8111-111111111111', null, 'kpi_all', 'All Tasks', 1, 0),
  ('66666666-6666-4666-8666-666666666602', '11111111-1111-4111-8111-111111111111', null, 'kpi_in_progress', 'In progress', 1, 1),
  ('66666666-6666-4666-8666-666666666603', '11111111-1111-4111-8111-111111111111', null, 'kpi_stuck', 'Stuck', 1, 2),
  ('66666666-6666-4666-8666-666666666604', '11111111-1111-4111-8111-111111111111', null, 'kpi_done', 'Done', 1, 3),
  ('66666666-6666-4666-8666-666666666605', '11111111-1111-4111-8111-111111111111', null, 'chart_status', 'Tasks by status', 2, 4),
  ('66666666-6666-4666-8666-666666666606', '11111111-1111-4111-8111-111111111111', null, 'chart_owner', 'Tasks by owner', 2, 5),
  ('66666666-6666-4666-8666-666666666607', '11111111-1111-4111-8111-111111111111', null, 'chart_priority', 'Tasks by priority', 2, 6),
  ('66666666-6666-4666-8666-666666666608', '11111111-1111-4111-8111-111111111111', null, 'chart_due_date', 'Tasks by due date', 2, 7),
  ('66666666-6666-4666-8666-666666666609', '11111111-1111-4111-8111-111111111111', null, 'list_overdue', 'Overdue tasks', 2, 8),
  ('66666666-6666-4666-8666-666666666610', '11111111-1111-4111-8111-111111111111', null, 'list_upcoming', 'Upcoming deadlines', 2, 9),
  ('66666666-6666-4666-8666-666666666611', '11111111-1111-4111-8111-111111111111', null, 'list_activity', 'Recent activity', 2, 10),
  ('66666666-6666-4666-8666-666666666612', '11111111-1111-4111-8111-111111111111', null, 'list_workload', 'Team workload', 2, 11)
on conflict (id) do nothing;
