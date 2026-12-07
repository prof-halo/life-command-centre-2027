-- Family & responsibilities: owner-only, never delegated, no automated legal conclusions.

create table public.family_members (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  relationship text,
  date_of_birth date,
  school text,
  notes text
);

create table public.family_records (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  member_id uuid references public.family_members(id) on delete set null,
  category text not null check (category in ('accommodation','household_support','children_welfare','school','medical','clothing_essentials','parenting','co_parenting','appointment','important_date','legal_administrative','other')),
  title text not null,
  record_date date,
  amount numeric(14,2),
  fin_transaction_id uuid references public.fin_transactions(id) on delete set null,
  status text,
  notes text,
  follow_up text,
  follow_up_date date,
  created_at timestamptz not null default now()
);

-- Entered by the owner from professional advice. The app stores, never interprets.
create table public.legal_matters (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  advisor text,
  advice_received text,
  outstanding_matters text,
  milestone_date date,
  status text default 'open',
  notes text
);

create table public.child_welfare_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  member_id uuid references public.family_members(id) on delete cascade,
  entry_type text not null check (entry_type in ('financial_provision','healthcare','education','developmental_milestone','parenting_activity','important_date','note')),
  entry_date date not null,
  amount numeric(14,2),
  title text not null,
  notes text,
  follow_up text
);

-- ---------- health, habits, learning ----------
create table public.habits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  goal_id uuid references public.goals(id) on delete set null,
  name text not null,
  kind text not null default 'boolean' check (kind in ('boolean','count','duration','quantity')),
  unit text,
  target_per_period numeric,
  period text not null default 'week' check (period in ('day','week','month')),
  days_of_week int[],                         -- 0=Sun
  is_active boolean not null default true
);

create table public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  habit_id uuid not null references public.habits(id) on delete cascade,
  log_date date not null,
  value numeric not null default 1,
  notes text,
  unique (habit_id, log_date)
);

create table public.health_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  log_date date not null,
  kind text not null check (kind in ('exercise','sleep','water','weight','checkup','meal','wellness')),
  value numeric,
  unit text,
  duration_minutes int,
  notes text
);

create table public.learning_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  goal_id uuid references public.goals(id) on delete set null,
  kind text not null check (kind in ('book','course','workshop','article')),
  title text not null,
  author_provider text,
  topic text,
  status text not null default 'planned' check (status in ('planned','in_progress','completed','dropped')),
  started_on date,
  completed_on date,
  notes text,
  practical_application text
);

-- ---------- academic & career ----------
create table public.research_outputs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  goal_id uuid references public.goals(id) on delete set null,
  title text not null,
  kind text not null default 'journal_article',
  stage text not null default 'idea' check (stage in ('idea','literature_review','data_collection','analysis','drafting','internal_review','journal_selection','submitted','peer_review','revision','accepted','published','rejected')),
  target_journal text,
  coauthors text,
  target_submission_date date,
  submitted_on date,
  notes text,
  updated_at timestamptz not null default now()
);

create table public.career_records (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('publication','workshop','presentation','conference','leadership','grant','collaboration','consultancy','award','teaching','communication','other')),
  title text not null,
  record_date date,
  organisation text,
  description text,
  for_promotion boolean not null default true
);
