-- Personal finance (kept separate from business records)

create table public.fin_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('bank','mobile_money','cash','savings','investment','emergency_fund')),
  institution text,
  currency text not null default 'GHS',
  opening_balance numeric(14,2),
  opening_balance_date date,
  opening_verified boolean not null default false,
  is_active boolean not null default true
);

create table public.fin_categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('income','expense','savings','investment','debt_service','transfer')),
  is_essential boolean not null default false,
  monthly_budget numeric(14,2),
  unique (owner_id, name)
);

create table public.fin_transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  txn_date date not null,
  kind text not null check (kind in ('income','expense','savings','investment','debt_service','transfer')),
  category_id uuid references public.fin_categories(id),
  account_id uuid references public.fin_accounts(id),
  amount numeric(14,2) not null check (amount > 0),
  description text,
  payment_method text,
  -- personal income from a business must be an explicit transfer/distribution
  from_business_id uuid,
  debt_id uuid,
  savings_goal_id uuid,
  is_family_support boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.fin_debts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  lender text not null,
  description text,
  principal numeric(14,2),
  opening_balance numeric(14,2),               -- verified January 2027 balance
  opening_balance_date date,
  interest_rate numeric(6,3),
  monthly_payment numeric(14,2),
  payment_day int check (payment_day between 1 and 31),
  start_date date,
  end_date date,
  is_active boolean not null default true
);

create table public.fin_savings_goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  purpose text,
  target_amount numeric(14,2),
  monthly_min numeric(14,2),
  monthly_max numeric(14,2),
  planned_monthly numeric(14,2),
  is_emergency_fund boolean not null default false,
  is_private boolean not null default false,
  target_date date
);

-- Historical reference figures: NEVER used as balances.
create table public.fin_reference_figures (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  label text not null,
  amount numeric(14,2) not null,
  period text not null,
  basis data_basis not null default 'historical_reference',
  note text
);

create table public.fin_balance_snapshots (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  account_id uuid not null references public.fin_accounts(id) on delete cascade,
  as_of date not null,
  balance numeric(14,2) not null,
  verified boolean not null default true,
  unique (account_id, as_of)
);

create table public.fin_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  kind text,
  value numeric(14,2) not null,
  valued_on date not null,
  basis data_basis not null default 'estimated'
);

-- ---------- businesses ----------
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  short_code text,
  description text,
  ownership_type text not null check (ownership_type in ('sole','joint','company')),
  ownership_pct numeric(5,2) not null check (ownership_pct > 0 and ownership_pct <= 100),
  registration_status text,
  revenue_streams text[] not null default '{}',
  objectives text,
  color text,
  is_active boolean not null default true,
  unique (owner_id, name)
);

alter table public.tasks add constraint tasks_business_fk foreign key (business_id) references public.businesses(id) on delete set null;
alter table public.projects add constraint projects_business_fk foreign key (business_id) references public.businesses(id) on delete set null;
alter table public.fin_transactions add constraint fin_txn_business_fk foreign key (from_business_id) references public.businesses(id) on delete set null;
alter table public.fin_transactions add constraint fin_txn_debt_fk foreign key (debt_id) references public.fin_debts(id) on delete set null;
alter table public.fin_transactions add constraint fin_txn_savings_fk foreign key (savings_goal_id) references public.fin_savings_goals(id) on delete set null;

create table public.biz_transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  txn_date date not null,
  kind text not null check (kind in ('revenue','direct_cost','operating_expense','employee_payment','asset_purchase','loan_in','loan_repayment','owner_drawing','distribution','capital_in')),
  stream text,                                 -- e.g. printing, photocopying, hotspot, subscriptions
  amount numeric(14,2) not null check (amount > 0),
  description text,
  payment_method text,
  customer_id uuid,
  employee_id uuid,
  -- whole-company figure (PATH) vs owner's own receipt
  scope text not null default 'company' check (scope in ('company','owner_share')),
  created_at timestamptz not null default now()
);

create table public.biz_employees (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  full_name text not null,
  role text,
  phone text,
  base_pay numeric(14,2),
  incentive_scheme text,
  start_date date,
  is_active boolean not null default true
);

create table public.biz_customers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  phone text,
  location text,
  plan text,
  status text default 'active',
  balance_owed numeric(14,2) default 0,
  notes text
);

alter table public.biz_transactions add constraint biz_txn_customer_fk foreign key (customer_id) references public.biz_customers(id) on delete set null;
alter table public.biz_transactions add constraint biz_txn_employee_fk foreign key (employee_id) references public.biz_employees(id) on delete set null;

create table public.biz_balance_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  kind text not null check (kind in ('asset','liability','cash')),
  name text not null,
  amount numeric(14,2) not null,
  as_of date not null,
  notes text
);
