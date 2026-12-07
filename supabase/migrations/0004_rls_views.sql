-- Row level security for every table.
do $$
declare
  r record;
begin
  for r in select * from (values
    ('goals','goals'),('goal_progress_log','goals'),('goal_reviews','goals'),
    ('projects','projects'),('milestones','goals'),('tasks','planner'),
    ('daily_plans','planner'),('calendar_events','calendar'),('attachments','settings'),
    ('notification_schedules','notifications'),('deadline_alert_settings','notifications'),
    ('notification_log','notifications'),('integration_status','settings'),('audit_log','settings'),
    ('fin_accounts','finance'),('fin_categories','finance'),('fin_transactions','finance'),
    ('fin_debts','finance'),('fin_savings_goals','finance'),('fin_reference_figures','finance'),
    ('fin_balance_snapshots','finance'),('fin_assets','finance'),
    ('businesses','business'),('biz_transactions','business'),('biz_employees','business'),
    ('biz_customers','business'),('biz_balance_items','business'),
    ('family_members','family'),('family_records','family'),('legal_matters','family'),
    ('child_welfare_entries','family'),
    ('habits','health'),('habit_logs','health'),('health_logs','health'),('learning_items','health'),
    ('research_outputs','academic'),('career_records','academic')
  ) as t(tbl, module)
  loop
    execute format('alter table public.%I enable row level security', r.tbl);
    execute format('alter table public.%I force row level security', r.tbl);
    execute format($p$create policy %I on public.%I for select to authenticated using (public.can_access(owner_id, %L::app_module, false))$p$, r.tbl||'_read', r.tbl, r.module);
    execute format($p$create policy %I on public.%I for insert to authenticated with check (public.can_access(owner_id, %L::app_module, true))$p$, r.tbl||'_insert', r.tbl, r.module);
    execute format($p$create policy %I on public.%I for update to authenticated using (public.can_access(owner_id, %L::app_module, true)) with check (public.can_access(owner_id, %L::app_module, true))$p$, r.tbl||'_update', r.tbl, r.module, r.module);
    execute format($p$create policy %I on public.%I for delete to authenticated using (public.can_access(owner_id, %L::app_module, true))$p$, r.tbl||'_delete', r.tbl, r.module);
  end loop;
end $$;

-- Private-flag rows (projects/milestones/tasks/events/savings) are owner-only even for delegates.
create policy projects_private on public.projects as restrictive for select to authenticated using (not is_private or public.is_owner(owner_id));
create policy milestones_private on public.milestones as restrictive for select to authenticated using (not is_private or public.is_owner(owner_id));
create policy tasks_private on public.tasks as restrictive for select to authenticated using (not is_private or public.is_owner(owner_id));
create policy events_private on public.calendar_events as restrictive for select to authenticated using (not is_private or public.is_owner(owner_id));
create policy savings_private on public.fin_savings_goals as restrictive for select to authenticated using (not is_private or public.is_owner(owner_id));
-- Audit and notification logs are append-only from the app.
create policy audit_no_update on public.audit_log as restrictive for update to authenticated using (false);
create policy audit_no_delete on public.audit_log as restrictive for delete to authenticated using (false);
create policy progress_log_no_update on public.goal_progress_log as restrictive for update to authenticated using (false);
create policy progress_log_no_delete on public.goal_progress_log as restrictive for delete to authenticated using (false);

alter table public.profiles enable row level security;
create policy profiles_self on public.profiles for select to authenticated using (id = auth.uid() or owner_id = auth.uid());
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid() and role = (select role from public.profiles where id = auth.uid()));

alter table public.invitations enable row level security;
create policy invitations_owner on public.invitations for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid() and role <> 'owner');

alter table public.module_permissions enable row level security;
create policy perms_read on public.module_permissions for select to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.profiles p where p.id = module_permissions.user_id and p.owner_id = auth.uid()));
create policy perms_owner_write on public.module_permissions for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = module_permissions.user_id and p.owner_id = auth.uid() and p.id <> auth.uid()))
  with check (exists (select 1 from public.profiles p where p.id = module_permissions.user_id and p.owner_id = auth.uid() and p.id <> auth.uid()));

alter table public.push_subscriptions enable row level security;
create policy push_self on public.push_subscriptions for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- goal progress (calculated, never auto-complete) ----------
create or replace view public.goal_progress with (security_invoker = true) as
select g.*,
  round(least(100, greatest(0, case g.progress_mode
    when 'manual' then coalesce(g.manual_progress, 0)
    when 'measure' then case when g.target_value is null or g.target_value = coalesce(g.baseline_value,0) then 0
         else (coalesce(g.current_value, g.baseline_value, 0) - coalesce(g.baseline_value,0))
              / (g.target_value - coalesce(g.baseline_value,0)) * 100 end
    else coalesce((select sum(m.weight) filter (where m.status = 'done') / nullif(sum(m.weight),0) * 100
                   from public.milestones m where m.goal_id = g.id), 0)
  end))::numeric, 1) as progress,
  (select count(*) from public.milestones m where m.goal_id = g.id) as milestone_count,
  (select count(*) from public.milestones m where m.goal_id = g.id and m.status = 'done') as milestones_done,
  (select min(m.due_date) from public.milestones m where m.goal_id = g.id and m.status <> 'done') as next_milestone_date,
  case
    when g.status in ('completed','cancelled','deferred') then g.status
    when g.target_date < (now() at time zone 'Africa/Accra')::date then 'overdue'::goal_status
    when exists (select 1 from public.milestones m where m.goal_id = g.id and m.status <> 'done'
                 and m.due_date < (now() at time zone 'Africa/Accra')::date) then 'at_risk'::goal_status
    else g.status
  end as computed_status
from public.goals g;

-- Manual progress changes must carry a reason and are audited.
create or replace function public.set_goal_progress(p_goal uuid, p_progress numeric, p_reason text)
returns void language plpgsql security invoker set search_path = public as $$
declare old numeric;
begin
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'An explanation is required for manual progress changes';
  end if;
  select progress into old from public.goal_progress where id = p_goal;
  update public.goals set progress_mode = 'manual', manual_progress = p_progress, updated_at = now() where id = p_goal;
  insert into public.goal_progress_log(goal_id, owner_id, old_progress, new_progress, reason)
  select p_goal, owner_id, old, p_progress, p_reason from public.goals where id = p_goal;
end $$;

create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;
create trigger goals_touch before update on public.goals for each row execute function public.touch_updated_at();

-- Storage bucket for attachments: path must start with the owner's user id.
insert into storage.buckets (id, name, public) values ('attachments','attachments', false) on conflict do nothing;
create policy attachments_owner_rw on storage.objects for all to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = auth.uid()::text);
