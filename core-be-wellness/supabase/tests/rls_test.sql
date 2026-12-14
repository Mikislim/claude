-- Prova della privacy (RLS). Si lancia dopo supabase_stub.sql e la migrazione.
-- Ogni controllo fallito interrompe lo script con un errore.
\set ON_ERROR_STOP 1
\set A '''00000000-0000-0000-0000-000000000001'''
\set T '''00000000-0000-0000-0000-000000000002'''
\set G '''00000000-0000-0000-0000-000000000003'''
\set M '''00000000-0000-0000-0000-000000000004'''

-- Schede cliente create dallo staff prima dell'invito
insert into public.members (id, full_name, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'Giulia Rossi', 'giulia@example.com'),
  ('00000000-0000-0000-0000-0000000000a2', 'Marco Bianchi', 'Marco@Example.com');
-- Gli utenti accettano l'invito: il trigger li collega alla scheda con la stessa email
insert into auth.users (id, email) values
  (:A, 'admin@example.com'), (:T, 'alessia@example.com'),
  (:G, 'giulia@example.com'), (:M, 'marco@example.com');
update public.profiles set role = 'admin' where email = 'admin@example.com';
update public.profiles set role = 'trainer' where email = 'alessia@example.com';
insert into public.trainers (id, profile_id, name, color)
  values ('00000000-0000-0000-0000-0000000000b1', :T, 'Alessia', '#e5484d');

do $$ begin
  assert (select count(*) from public.members where profile_id is not null) = 2, 'collegamento per email fallito';
end $$;

-- ── Come trainer ──
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';

insert into public.slots (id, weekday, start_time, kind, capacity, trainer_id) values
  ('00000000-0000-0000-0000-0000000000c1', 2, '12:30', 'small', 6, '00000000-0000-0000-0000-0000000000b1'),
  ('00000000-0000-0000-0000-0000000000c2', 5, '09:00', 'personal', 1, '00000000-0000-0000-0000-0000000000b1');
insert into public.slot_members (slot_id, member_id, since) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', '2026-01-01'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', '2026-01-01'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000a1', '2026-01-01');

do $$ declare n int; begin
  n := public.generate_sessions('2026-12-14', '2026-12-20');
  assert n = 2, 'attese 2 lezioni, create ' || n;
  n := public.generate_sessions('2026-12-14', '2026-12-20');
  assert n = 0, 'la seconda generazione non deve duplicare';
  assert (select count(*) from public.session_members) = 3, 'iscritti fissi non copiati';
end $$;

insert into public.workout_cards (session_id, member_id, exercises, trainer_id)
select s.id, '00000000-0000-0000-0000-0000000000a1', '[{"n":"Squat","sr":"4x8","kg":"40"}]', '00000000-0000-0000-0000-0000000000b1'
  from public.sessions s where s.slot_id = '00000000-0000-0000-0000-0000000000c1';
insert into public.charges (id, member_id, description, amount_cents) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000a1', 'Mensile dicembre', 9000),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000a2', 'Mensile dicembre', 9000);

do $$ declare r1 text; r2 text; begin
  r1 := public.mark_charge_paid('00000000-0000-0000-0000-0000000000d1');
  r2 := public.mark_charge_paid('00000000-0000-0000-0000-0000000000d2');
  assert r1 = extract(year from now()) || '-0001', 'numero ricevuta errato: ' || r1;
  assert r2 = extract(year from now()) || '-0002', 'numero ricevuta errato: ' || r2;
  assert public.mark_charge_paid('00000000-0000-0000-0000-0000000000d1') = r1, 'la ricevuta non deve cambiare';
end $$;

-- Spostare la lezione di gruppo notifica entrambi i clienti
update public.sessions set start_time = '13:00' where slot_id = '00000000-0000-0000-0000-0000000000c1';
insert into public.staff_notes (author_id, body) values (:T, 'Martedì porto io le chiavi');

-- ── Come Giulia (cliente) ──
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
do $$ begin
  assert (select count(*) from public.members) = 1, 'il cliente vede altri clienti';
  assert (select count(*) from public.sessions) = 2, 'Giulia deve vedere le sue 2 lezioni';
  assert (select count(*) from public.session_members) = 2, 'il cliente vede gli altri iscritti';
  assert (select count(*) from public.workout_cards) = 1, 'scheda non visibile';
  assert (select count(*) from public.charges) = 1, 'il cliente vede pagamenti altrui';
  assert (select count(*) from public.slots) = 0, 'il cliente vede l''orario della palestra';
  assert (select count(*) from public.staff_notes) = 0, 'il cliente vede la bacheca staff';
  assert (select count(*) from public.profiles) = 1, 'il cliente vede altri profili';
  assert (select count(*) from public.member_stats) = 1, 'il cliente vede le statistiche di altri';
  -- 1 pagamento + 1 scheda + 1 spostamento
  assert (select count(*) from public.notifications) = 3, 'notifiche attese 3, trovate ' || (select count(*) from public.notifications);
end $$;

do $$ begin
  perform public.generate_sessions('2026-12-21', '2026-12-27');
  raise exception 'il cliente non deve poter creare lezioni';
exception when raise_exception then
  if sqlerrm <> 'solo lo staff' then raise; end if;
end $$;

do $$ begin
  perform public.mark_charge_paid('00000000-0000-0000-0000-0000000000d2');
  raise exception 'il cliente non deve poter saldare';
exception when raise_exception then
  if sqlerrm <> 'solo lo staff' then raise; end if;
end $$;

-- Scritture vietate: non danno errore ma non toccano nulla
update public.charges set paid_at = null;
update public.members set plan = 'Gratis';
delete from public.workout_cards;

-- Certificato: può caricare il proprio, non quello di Marco, e non può auto-approvarlo
insert into public.certificates (member_id, file_path) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1/cert.pdf');
do $$ begin
  insert into public.certificates (member_id, file_path, status) values ('00000000-0000-0000-0000-0000000000a1', 'x', 'approved');
  raise exception 'auto-approvazione permessa';
exception when insufficient_privilege then null; end $$;
do $$ begin
  insert into public.certificates (member_id, file_path) values ('00000000-0000-0000-0000-0000000000a2', 'x');
  raise exception 'certificato per altri permesso';
exception when insufficient_privilege then null; end $$;

insert into storage.objects (bucket_id, name) values ('certificates', '00000000-0000-0000-0000-0000000000a1/cert.pdf');
do $$ begin
  insert into storage.objects (bucket_id, name) values ('certificates', '00000000-0000-0000-0000-0000000000a2/cert.pdf');
  raise exception 'upload nella cartella di altri permesso';
exception when insufficient_privilege then null; end $$;

select public.update_my_prefs(false, true);
select public.mark_my_notifications_read();

-- ── Come Marco (cliente) ──
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
do $$ begin
  assert (select count(*) from public.sessions) = 1, 'Marco deve vedere solo la lezione di gruppo';
  assert (select count(*) from public.workout_cards) = 0, 'Marco vede la scheda di Giulia';
  assert (select count(*) from public.certificates) = 0, 'Marco vede il certificato di Giulia';
  assert (select count(*) from storage.objects) = 0, 'Marco vede il file di Giulia';
  assert (select count(*) from public.notifications where read_at is null) = 2, 'notifiche di Marco errate';
end $$;

-- ── Anonimo ──
set request.jwt.claim.sub = '';
set role anon;
do $$ begin
  assert (select count(*) from public.members) = 0, 'anonimo vede clienti';
  assert (select count(*) from public.trainers) = 0, 'anonimo vede trainer';
end $$;

-- ── Controlli finali senza RLS ──
reset role;
do $$ begin
  assert (select count(*) from public.charges where paid_at is not null) = 2, 'il cliente ha modificato i pagamenti';
  assert (select count(*) from public.members where plan = 'Gratis') = 0, 'il cliente ha modificato il piano';
  assert (select count(*) from public.workout_cards) = 1, 'il cliente ha cancellato la scheda';
  assert (select notify_push from public.members where full_name = 'Giulia Rossi') = false, 'preferenze non salvate';
  assert (select count(*) from public.notifications where read_at is not null) = 3, 'notifiche non segnate come lette';
end $$;

-- ── Invito prima della scheda cliente: il collegamento avviene alla creazione della scheda ──
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000005', 'paolo@example.com');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
insert into public.members (full_name, email) values ('Paolo Verdi', 'Paolo@Example.com');
-- Un admin con la stessa email di un cliente non viene collegato
insert into public.members (full_name, email) values ('Omonimo Admin', 'admin@example.com');
reset role;
do $$ begin
  assert (select profile_id from public.members where full_name = 'Paolo Verdi') = '00000000-0000-0000-0000-000000000005',
    'scheda creata dopo l''invito non collegata';
  assert (select profile_id from public.members where full_name = 'Omonimo Admin') is null,
    'scheda collegata a un account staff';
end $$;

select 'TUTTI I CONTROLLI SUPERATI' as esito;
