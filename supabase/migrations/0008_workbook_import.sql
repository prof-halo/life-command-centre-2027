-- Import of the personal financial tracker workbook (history) and later re-imports.
alter table public.fin_transactions
  add column if not exists source text,                 -- e.g. 'workbook'
  add column if not exists external_ref text,           -- workbook Transaction ID (EXP-0001 / INC-0001)
  add column if not exists is_historical boolean not null default false,
  add column if not exists flow text check (flow in ('in','out')),
  add column if not exists scope text check (scope in ('personal','business','transfer')),
  add column if not exists business_id uuid references public.businesses(id) on delete set null,
  add column if not exists source_category text,        -- original workbook category
  add column if not exists source_type text;            -- original workbook transaction type
create unique index if not exists fin_transactions_external_ref_uq
  on public.fin_transactions (owner_id, source, external_ref) where external_ref is not null;

alter table public.fin_debts   add column if not exists external_ref text;
alter table public.fin_assets  add column if not exists external_ref text;
alter table public.fin_assets  add column if not exists cost numeric(14,2);
alter table public.fin_accounts add column if not exists external_ref text;
create unique index if not exists fin_debts_external_ref_uq  on public.fin_debts  (owner_id, external_ref) where external_ref is not null;
create unique index if not exists fin_assets_external_ref_uq on public.fin_assets (owner_id, external_ref) where external_ref is not null;
create unique index if not exists fin_accounts_external_ref_uq on public.fin_accounts (owner_id, external_ref) where external_ref is not null;

-- Log of each workbook import, shown in Finance.
create table if not exists public.fin_imports (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  imported_at timestamptz not null default now(),
  file_name text,
  rows_read int not null default 0,
  rows_added int not null default 0,
  rows_updated int not null default 0,
  rows_skipped int not null default 0,
  latest_txn_date date,
  note text
);
alter table public.fin_imports enable row level security;
create policy fin_imports_owner on public.fin_imports for all to authenticated
  using (private.can_access(owner_id, 'finance', false))
  with check (private.can_access(owner_id, 'finance', true));
