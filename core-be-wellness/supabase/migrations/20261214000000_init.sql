-- Core Be Wellness: schema iniziale
-- Regola base: lo staff (admin e trainer) vede tutto; il cliente vede solo i propri dati.

create extension if not exists pgcrypto;

-- ───────────────────────── Tabelle ─────────────────────────

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'client' check (role in ('admin', 'trainer', 'client')),
  full_name text not null default '',
  email text not null default '',
  created_at timestamptz not null default now()
);

create table public.trainers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles (id) on delete set null,
  name text not null,
  color text not null default '#ffcc00' check (color ~ '^#[0-9a-fA-F]{6}$'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles (id) on delete set null,
  full_name text not null,
  email text,
  phone text,
  plan text,
  plan_expires_on date,
  goal text,
  limits text,
  coach_id uuid references public.trainers (id) on delete set null,
  notify_push boolean not null default true,
  notify_email boolean not null default true,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index members_email_key on public.members (lower(email)) where email is not null;

-- Orario settimanale fisso (1 = lunedì … 7 = domenica)
create table public.slots (
  id uuid primary key default gen_random_uuid(),
  weekday smallint not null check (weekday between 1 and 7),
  start_time time not null,
  duration_min smallint not null default 60 check (duration_min between 15 and 240),
  kind text not null check (kind in ('small', 'personal')),
  capacity smallint not null check (capacity between 1 and 6),
  trainer_id uuid references public.trainers (id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Appuntamenti fissi: chi viene a quale slot ogni settimana
create table public.slot_members (
  slot_id uuid not null references public.slots (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  since date not null default current_date,
  primary key (slot_id, member_id)
);

-- Singole lezioni sul calendario (create dallo slot o a mano)
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid references public.slots (id) on delete set null,
  date date not null,
  start_time time not null,
  duration_min smallint not null default 60,
  kind text not null check (kind in ('small', 'personal')),
  capacity smallint not null check (capacity between 1 and 6),
  trainer_id uuid references public.trainers (id) on delete set null,
  cancelled boolean not null default false,
  note text,
  created_at timestamptz not null default now(),
  unique (slot_id, date)
);
create index sessions_date_idx on public.sessions (date);

create table public.session_members (
  session_id uuid not null references public.sessions (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  primary key (session_id, member_id)
);
create index session_members_member_idx on public.session_members (member_id);

-- Scheda di allenamento di un cliente per una lezione
create table public.workout_cards (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  exercises jsonb not null default '[]'::jsonb check (jsonb_typeof(exercises) = 'array'),
  note text,
  trainer_id uuid references public.trainers (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (session_id, member_id)
);

-- Pagamenti dovuti; quando vengono saldati ricevono un numero di ricevuta
create table public.charges (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  description text not null,
  amount_cents integer not null check (amount_cents > 0),
  due_on date not null default current_date,
  paid_at timestamptz,
  receipt_number text unique,
  created_at timestamptz not null default now()
);
create index charges_member_idx on public.charges (member_id);

create table public.receipt_counters (
  year integer primary key,
  last integer not null default 0
);

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  file_path text not null,
  expires_on date,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  uploaded_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index certificates_member_idx on public.certificates (member_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  kind text not null check (kind in ('session', 'card', 'payment', 'certificate', 'notice')),
  title text not null,
  body text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_member_idx on public.notifications (member_id, created_at desc);

-- Bacheca interna dello staff
create table public.staff_notes (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references public.profiles (id) on delete set null,
  body text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

-- Riepilogo per la lista clienti: ultima lezione fatta e pagamenti aperti.
-- security_invoker: rispetta le regole RLS di chi la legge.
create view public.member_stats with (security_invoker = true) as
select m.id as member_id,
       (select max(s.date) from public.session_members sm
          join public.sessions s on s.id = sm.session_id
         where sm.member_id = m.id and not s.cancelled and s.date <= current_date) as last_session,
       (select count(*) from public.charges c where c.member_id = m.id and c.paid_at is null) as unpaid_count,
       (select coalesce(sum(c.amount_cents), 0) from public.charges c where c.member_id = m.id and c.paid_at is null) as unpaid_cents
  from public.members m;

-- ───────────────────────── Funzioni di supporto ─────────────────────────

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role in ('admin', 'trainer')
  );
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin');
$$;

create or replace function public.my_member_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select m.id from public.members m where m.profile_id = auth.uid();
$$;

-- Un nuovo utente (invitato dallo staff) diventa cliente e viene collegato
-- alla scheda cliente con la stessa email. Le registrazioni pubbliche vanno
-- disattivate su Supabase: si entra solo su invito.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data ->> 'full_name', ''));

  update public.members m
     set profile_id = new.id
   where m.profile_id is null
     and new.email is not null
     and lower(m.email) = lower(new.email);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Crea le lezioni mancanti di un intervallo partendo dall'orario fisso,
-- con dentro i clienti fissi di ciascuno slot.
create or replace function public.generate_sessions(p_from date, p_to date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  if not public.is_staff() then
    raise exception 'solo lo staff';
  end if;
  if p_to < p_from or p_to - p_from > 62 then
    raise exception 'intervallo non valido';
  end if;

  with days as (
    select d::date as date from generate_series(p_from, p_to, interval '1 day') d
  ), created as (
    insert into public.sessions (slot_id, date, start_time, duration_min, kind, capacity, trainer_id)
    select s.id, days.date, s.start_time, s.duration_min, s.kind, s.capacity, s.trainer_id
      from public.slots s
      join days on extract(isodow from days.date) = s.weekday
     where s.active
    on conflict (slot_id, date) do nothing
    returning id, slot_id, date
  ), filled as (
    insert into public.session_members (session_id, member_id)
    select c.id, sm.member_id
      from created c
      join public.slot_members sm on sm.slot_id = c.slot_id and sm.since <= c.date
      join public.members m on m.id = sm.member_id and m.archived_at is null
    on conflict do nothing
  )
  select count(*) into n from created;
  return n;
end;
$$;

-- Segna un pagamento come saldato e assegna il numero di ricevuta (es. 2026-0007)
create or replace function public.mark_charge_paid(p_charge uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  y integer := extract(year from now())::integer;
  n integer;
  num text;
begin
  if not public.is_staff() then
    raise exception 'solo lo staff';
  end if;

  select receipt_number into num from public.charges where id = p_charge for update;
  if not found then
    raise exception 'pagamento non trovato';
  end if;
  if num is not null then
    return num;
  end if;

  insert into public.receipt_counters (year, last) values (y, 1)
  on conflict (year) do update set last = public.receipt_counters.last + 1
  returning last into n;

  num := y || '-' || lpad(n::text, 4, '0');
  update public.charges set paid_at = now(), receipt_number = num where id = p_charge;
  return num;
end;
$$;

-- Il cliente può cambiare solo le proprie preferenze di notifica
create or replace function public.update_my_prefs(p_push boolean, p_email boolean)
returns void language sql security definer set search_path = '' as $$
  update public.members set notify_push = p_push, notify_email = p_email
   where profile_id = auth.uid();
$$;

create or replace function public.mark_my_notifications_read()
returns void language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now()
   where read_at is null and member_id = public.my_member_id();
$$;

-- ───────────────────────── Notifiche automatiche ─────────────────────────

create or replace function public.notify_session_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  t text;
  b text;
begin
  if new.cancelled and not old.cancelled then
    t := 'Lezione annullata';
  elsif old.cancelled and not new.cancelled then
    t := 'Lezione confermata di nuovo';
  elsif new.date <> old.date or new.start_time <> old.start_time then
    t := 'Lezione spostata';
  elsif new.trainer_id is distinct from old.trainer_id then
    t := 'Cambio trainer';
  else
    return new;
  end if;

  b := to_char(new.date, 'DD/MM/YYYY') || ' alle ' || to_char(new.start_time, 'HH24:MI');
  if t = 'Lezione spostata' then
    b := 'Prima: ' || to_char(old.date, 'DD/MM') || ' ' || to_char(old.start_time, 'HH24:MI') || ' · ora: ' || b;
  end if;

  insert into public.notifications (member_id, kind, title, body)
  select sm.member_id, 'session', t, b
    from public.session_members sm where sm.session_id = new.id;
  return new;
end;
$$;

create trigger sessions_notify after update on public.sessions
  for each row execute function public.notify_session_change();

create or replace function public.notify_card()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  d date;
begin
  select s.date into d from public.sessions s where s.id = new.session_id;
  insert into public.notifications (member_id, kind, title, body)
  values (new.member_id, 'card', 'Nuova scheda di allenamento',
          'Il trainer ha inserito la scheda della lezione del ' || to_char(d, 'DD/MM'));
  return new;
end;
$$;

create trigger workout_cards_notify after insert on public.workout_cards
  for each row execute function public.notify_card();

create or replace function public.notify_charge()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (member_id, kind, title, body)
  values (new.member_id, 'payment', 'Nuovo pagamento da saldare',
          new.description || ' · ' || to_char(new.amount_cents / 100.0, 'FM999G990D00') || ' €');
  return new;
end;
$$;

create trigger charges_notify after insert on public.charges
  for each row execute function public.notify_charge();

-- ───────────────────────── Row Level Security ─────────────────────────

alter table public.profiles enable row level security;
alter table public.trainers enable row level security;
alter table public.members enable row level security;
alter table public.slots enable row level security;
alter table public.slot_members enable row level security;
alter table public.sessions enable row level security;
alter table public.session_members enable row level security;
alter table public.workout_cards enable row level security;
alter table public.charges enable row level security;
alter table public.receipt_counters enable row level security;
alter table public.certificates enable row level security;
alter table public.notifications enable row level security;
alter table public.staff_notes enable row level security;

-- Profili: ognuno vede il proprio, lo staff li vede tutti, solo l'admin cambia i ruoli
create policy profiles_self on public.profiles for select using (id = auth.uid() or public.is_staff());
create policy profiles_admin on public.profiles for update using (public.is_admin()) with check (public.is_admin());

-- Trainer: nome e colore sono visibili a tutti gli utenti autenticati
create policy trainers_read on public.trainers for select to authenticated using (true);
create policy trainers_admin on public.trainers for all using (public.is_admin()) with check (public.is_admin());

-- Clienti
create policy members_staff on public.members for all using (public.is_staff()) with check (public.is_staff());
create policy members_self on public.members for select using (profile_id = auth.uid());

-- Orario fisso: solo staff
create policy slots_staff on public.slots for all using (public.is_staff()) with check (public.is_staff());
create policy slot_members_staff on public.slot_members for all using (public.is_staff()) with check (public.is_staff());

-- Lezioni: il cliente vede solo quelle a cui partecipa, mai gli altri iscritti
create policy sessions_staff on public.sessions for all using (public.is_staff()) with check (public.is_staff());
create policy sessions_self on public.sessions for select using (
  exists (select 1 from public.session_members sm
           where sm.session_id = sessions.id and sm.member_id = public.my_member_id())
);
create policy session_members_staff on public.session_members for all using (public.is_staff()) with check (public.is_staff());
create policy session_members_self on public.session_members for select using (member_id = public.my_member_id());

create policy cards_staff on public.workout_cards for all using (public.is_staff()) with check (public.is_staff());
create policy cards_self on public.workout_cards for select using (member_id = public.my_member_id());

create policy charges_staff on public.charges for all using (public.is_staff()) with check (public.is_staff());
create policy charges_self on public.charges for select using (member_id = public.my_member_id());

-- receipt_counters: nessuna policy, si usa solo tramite mark_charge_paid

create policy certificates_staff on public.certificates for all using (public.is_staff()) with check (public.is_staff());
create policy certificates_self_read on public.certificates for select using (member_id = public.my_member_id());
create policy certificates_self_insert on public.certificates for insert with check (
  member_id = public.my_member_id() and status = 'pending' and reviewed_at is null
);

create policy notifications_staff on public.notifications for all using (public.is_staff()) with check (public.is_staff());
create policy notifications_self on public.notifications for select using (member_id = public.my_member_id());

create policy staff_notes_staff on public.staff_notes for all using (public.is_staff()) with check (public.is_staff());

-- Le funzioni interne non devono essere chiamabili dall'esterno
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.notify_session_change() from public, anon, authenticated;
revoke execute on function public.notify_card() from public, anon, authenticated;
revoke execute on function public.notify_charge() from public, anon, authenticated;
revoke execute on function public.generate_sessions(date, date) from public, anon;
revoke execute on function public.mark_charge_paid(uuid) from public, anon;
revoke execute on function public.update_my_prefs(boolean, boolean) from public, anon;
revoke execute on function public.mark_my_notifications_read() from public, anon;

-- ───────────────────────── Archivio certificati ─────────────────────────
-- Bucket privato; il percorso del file inizia con l'id del cliente: {member_id}/nome.pdf

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('certificates', 'certificates', false, 10485760,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/heic'])
on conflict (id) do nothing;

create policy certificates_files_staff on storage.objects for all
  using (bucket_id = 'certificates' and public.is_staff())
  with check (bucket_id = 'certificates' and public.is_staff());

create policy certificates_files_self_read on storage.objects for select
  using (bucket_id = 'certificates' and (storage.foldername(name))[1] = public.my_member_id()::text);

create policy certificates_files_self_upload on storage.objects for insert
  with check (bucket_id = 'certificates' and (storage.foldername(name))[1] = public.my_member_id()::text);
