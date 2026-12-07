-- 2027 Life Command Centre: core schema
-- Every row belongs to an owner (owner_id). Access is owner-only by default;
-- future delegated users get per-module permissions (never for the family module).

create extension if not exists pgcrypto;

-- ---------- enums ----------
create type app_role as enum ('owner','personal_assistant','financial_assistant','business_manager','viewer');
create type app_module as enum ('dashboard','goals','planner','calendar','academic','finance','business','family','health','projects','reports','notifications','settings');
create type life_area as enum ('academic_professional','financial','business','family','health_development');
create type goal_level as enum ('annual','quarterly','monthly','weekly','daily');
create type goal_status as enum ('not_started','in_progress','on_track','at_risk','overdue','completed','deferred','cancelled');
create type priority_level as enum ('critical','high','medium','low');
create type task_status as enum ('todo','in_progress','done','cancelled');
create type data_basis as enum ('actual','planned','estimated','historical_reference');

-- ---------- users, roles, invitations ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role app_role not null default 'viewer',
  owner_id uuid references auth.users(id),          -- whose data this user works on (self for owner)
  timezone text not null default 'Africa/Accra',
  currency text not null default 'GHS',
  theme text not null default 'system',
  created_at timestamptz not null default now()
);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  role app_role not null,
  owner_id uuid references auth.users(id),           -- null only for the bootstrap owner invitation
  invited_at timestamptz not null default now(),
  accepted_at timestamptz,
  revoked boolean not null default false
);

create table public.module_permissions (
  user_id uuid references auth.users(id) on delete cascade,
  module app_module not null,
  can_read boolean not null default true,
  can_write boolean not null default false,
  primary key (user_id, module),
  constraint no_family_delegation check (module <> 'family')
);

-- Block any sign-up that has not been invited (no public registration).
create or replace function public.enforce_invitation() returns trigger
language plpgsql security definer set search_path = public as $$
declare inv public.invitations;
begin
  select * into inv from public.invitations
   where lower(email) = lower(new.email) and not revoked and accepted_at is null;
  if not found then
    raise exception 'Registration is by invitation only';
  end if;
  return new;
end $$;

create trigger auth_users_invitation_check before insert on auth.users
for each row execute function public.enforce_invitation();

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare inv public.invitations;
begin
  select * into inv from public.invitations where lower(email) = lower(new.email) and not revoked and accepted_at is null;
  insert into public.profiles(id, full_name, role, owner_id)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), inv.role,
          case when inv.role = 'owner' then new.id else inv.owner_id end);
  update public.invitations set accepted_at = now() where id = inv.id;
  if inv.role = 'owner' then
    perform public.seed_owner_data(new.id);
  end if;
  return new;
end $$;

-- ---------- access helpers ----------
create or replace function public.is_owner(row_owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() = row_owner
$$;

create or replace function public.can_access(row_owner uuid, m app_module, want_write boolean)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() = row_owner
      or (m <> 'family' and exists (
            select 1 from public.profiles p
            join public.module_permissions mp on mp.user_id = p.id
           where p.id = auth.uid() and p.owner_id = row_owner and mp.module = m
             and (mp.can_write or not want_write) and mp.can_read))
$$;

-- ---------- generic audit log ----------
create table public.audit_log (
  id bigserial primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid,
  entity text not null,
  entity_id uuid,
  action text not null,
  detail jsonb,
  at timestamptz not null default now()
);

-- ---------- goals ----------
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  parent_id uuid references public.goals(id) on delete cascade,
  level goal_level not null default 'annual',
  code text,                                   -- e.g. 'G1'
  title text not null,
  description text,
  life_area life_area not null,
  priority priority_level not null default 'high',
  start_date date,
  target_date date,
  measure_unit text,                           -- e.g. 'manuscripts', 'sessions', '% debt reduced'
  baseline_value numeric,
  target_value numeric,
  current_value numeric,
  progress_mode text not null default 'milestones' check (progress_mode in ('milestones','measure','manual')),
  manual_progress numeric check (manual_progress between 0 and 100),
  status goal_status not null default 'not_started',
  notes text,
  sort_order int default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.goal_progress_log (
  id bigserial primary key,
  goal_id uuid not null references public.goals(id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  old_progress numeric,
  new_progress numeric,
  old_value numeric,
  new_value numeric,
  reason text not null,
  changed_by uuid default auth.uid(),
  at timestamptz not null default now()
);

create table public.goal_reviews (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals(id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  review_date date not null default (now() at time zone 'Africa/Accra')::date,
  status goal_status,
  summary text,
  next_steps text
);

-- ---------- projects ----------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  goal_id uuid references public.goals(id) on delete set null,
  business_id uuid,
  name text not null,
  description text,
  category life_area not null,
  start_date date,
  end_date date,
  budget numeric(14,2),
  status goal_status not null default 'not_started',
  risks text,
  notes text,
  is_private boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- milestones (goal or project) ----------
create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  goal_id uuid references public.goals(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  title text not null,
  description text,
  due_date date,
  weight numeric not null default 1,
  status task_status not null default 'todo',
  completed_at timestamptz,
  show_on_calendar boolean not null default false,
  is_private boolean not null default false,
  sort_order int default 0
);

-- ---------- tasks ----------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  parent_task_id uuid references public.tasks(id) on delete cascade,
  goal_id uuid references public.goals(id) on delete set null,
  milestone_id uuid references public.milestones(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  business_id uuid,
  title text not null,
  notes text,
  category life_area,
  priority priority_level not null default 'medium',
  due_date date,
  due_time time,
  estimated_minutes int,
  actual_minutes int,
  status task_status not null default 'todo',
  recurrence text,                              -- RFC 5545 RRULE, e.g. 'FREQ=WEEKLY;BYDAY=SU'
  rescheduled_count int not null default 0,
  completed_at timestamptz,
  is_private boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- daily planning ----------
create table public.daily_plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  plan_date date not null,
  priority_task_ids uuid[] not null default '{}',   -- the three most important
  morning_done_at timestamptz,
  accomplished text,
  unfinished text,
  why_unfinished text,
  move_to_tomorrow text,
  lesson text,
  evening_done_at timestamptz,
  execution_score numeric,
  unique (owner_id, plan_date)
);

-- ---------- calendar ----------
create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  description text,
  category text not null default 'personal',  -- academic, business, family, finance, health, personal
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  recurrence text,
  source text not null default 'app',          -- app | google
  external_id text,
  goal_id uuid references public.goals(id) on delete set null,
  milestone_id uuid references public.milestones(id) on delete cascade,
  is_private boolean not null default false,
  unique (owner_id, source, external_id)
);

-- ---------- attachments (files live in storage bucket 'attachments') ----------
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  module app_module not null,
  entity text not null,
  entity_id uuid not null,
  storage_path text not null,
  file_name text,
  mime_type text,
  size_bytes bigint,
  uploaded_at timestamptz not null default now()
);

-- ---------- notifications ----------
create table public.notification_schedules (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null,
  name text not null,
  description text,
  schedule text not null,                     -- cron expression in Africa/Accra (= UTC, no DST)
  channels text[] not null default '{push,email}',
  enabled boolean not null default true,
  unique (owner_id, key)
);

create table public.deadline_alert_settings (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  days_before int[] not null default '{7,3,1,0}',
  overdue_daily boolean not null default true,
  channels text[] not null default '{push}',
  quiet_hours_start time default '21:30',
  quiet_hours_end time default '05:30'
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create table public.notification_log (
  id bigserial primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  type text not null,
  channel text not null,
  recipient text,
  scheduled_for timestamptz,
  sent_at timestamptz,
  status text not null default 'pending' check (status in ('pending','sent','failed','skipped')),
  failure_reason text,
  dedupe_key text unique,
  payload jsonb
);

create table public.integration_status (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  integration text not null,                  -- email_provider, web_push, google_calendar
  configured boolean not null default false,
  detail text,
  updated_at timestamptz not null default now(),
  primary key (owner_id, integration)
);
