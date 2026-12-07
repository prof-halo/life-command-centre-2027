-- Keep security-definer helpers out of the public API.
create schema if not exists private;
grant usage on schema private to authenticated;
alter function public.can_access(uuid, app_module, boolean) set schema private;
alter function public.is_owner(uuid) set schema private;
revoke execute on function private.can_access(uuid, app_module, boolean) from public, anon;
revoke execute on function private.is_owner(uuid) from public, anon;
grant execute on function private.can_access(uuid, app_module, boolean) to authenticated;
grant execute on function private.is_owner(uuid) to authenticated;
revoke execute on function public.enforce_invitation() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
alter function public.seed_owner_data(uuid) set schema private;
alter function public.enforce_invitation() set schema private;
alter function public.handle_new_user() set schema private;
-- handle_new_user calls seed_owner_data unqualified; point its search_path at both schemas.
alter function private.handle_new_user() set search_path = public, private;
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare inv public.invitations;
begin
  select * into inv from public.invitations where lower(email) = lower(new.email) and not revoked and accepted_at is null;
  insert into public.profiles(id, full_name, role, owner_id)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), inv.role,
          case when inv.role = 'owner' then new.id else inv.owner_id end);
  update public.invitations set accepted_at = now() where id = inv.id;
  if inv.role = 'owner' then
    perform private.seed_owner_data(new.id);
  end if;
  return new;
end $$;
