-- Collega una scheda cliente all'account con la stessa email anche quando
-- l'account esiste già (es. invito mandato dalla dashboard di Supabase prima
-- di creare il cliente nell'app).
create or replace function public.link_member_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.profile_id is null and new.email is not null then
    select p.id into new.profile_id
      from public.profiles p
     where lower(p.email) = lower(new.email)
       and p.role = 'client'
       and not exists (select 1 from public.members m where m.profile_id = p.id and m.id <> new.id)
     limit 1;
  end if;
  return new;
end;
$$;

revoke execute on function public.link_member_profile() from public, anon, authenticated;

create trigger members_link_profile
  before insert or update of email on public.members
  for each row execute function public.link_member_profile();
