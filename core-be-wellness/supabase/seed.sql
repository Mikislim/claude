-- Dati di prova SOLO per lo sviluppo locale (supabase db reset). Non usare in produzione.
insert into public.trainers (id, name, color) values
  ('10000000-0000-0000-0000-000000000001', 'Alessia', '#e5484d'),
  ('10000000-0000-0000-0000-000000000002', 'Matteo',  '#2f6fed'),
  ('10000000-0000-0000-0000-000000000003', 'Irene',   '#1f9d61'),
  ('10000000-0000-0000-0000-000000000004', 'Nicola',  '#f0b400');

-- Orario fisso: lun–ven 7 fasce, sabato 2 fasce
insert into public.slots (weekday, start_time, kind, capacity, trainer_id)
select d, t.start_time::time, t.kind, case t.kind when 'personal' then 1 else 6 end,
       ('10000000-0000-0000-0000-00000000000' || (1 + (d + t.n) % 4))::uuid
  from generate_series(1, 5) d,
       (values (0, '07:00', 'small'), (1, '09:00', 'personal'), (2, '10:30', 'personal'), (3, '12:30', 'small'),
               (4, '17:00', 'personal'), (5, '18:30', 'small'), (6, '19:45', 'small')) as t(n, start_time, kind)
union all
select 6, '09:30', 'small', 6, '10000000-0000-0000-0000-000000000003'
union all
select 6, '11:00', 'personal', 1, '10000000-0000-0000-0000-000000000004';

insert into public.members (id, full_name, email, phone, plan, plan_expires_on, goal, limits, coach_id) values
  ('20000000-0000-0000-0000-000000000001', 'Giulia Rossi', 'giulia@example.com', '333 000 0001', 'Trimestrale', current_date + 40,
   'Tonificare e migliorare la postura', 'Fastidio al ginocchio destro: niente salti', '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000002', 'Marco Bianchi', 'marco@example.com', '333 000 0002', 'Mensile', current_date + 10,
   'Perdere 5 kg', null, '10000000-0000-0000-0000-000000000002'),
  ('20000000-0000-0000-0000-000000000003', 'Sara Conti', 'sara@example.com', null, 'Pacchetto 10 personal', null,
   'Rientro dopo la gravidanza', 'Lavoro sul pavimento pelvico', '10000000-0000-0000-0000-000000000003'),
  ('20000000-0000-0000-0000-000000000004', 'Luca Ferri', 'luca@example.com', null, 'Mensile', current_date - 90,
   null, null, null);
update public.members set created_at = now() - interval '200 days' where full_name = 'Luca Ferri';

-- Giulia: martedì 12:30 small group e venerdì 09:00 personal; Marco con lei il martedì
insert into public.slot_members (slot_id, member_id, since)
select s.id, m.id, current_date - 30
  from public.slots s, public.members m
 where (s.weekday = 2 and s.start_time = '12:30' and m.full_name in ('Giulia Rossi', 'Marco Bianchi'))
    or (s.weekday = 5 and s.start_time = '09:00' and m.full_name = 'Giulia Rossi')
    or (s.weekday = 3 and s.start_time = '17:00' and m.full_name = 'Sara Conti');

insert into public.charges (member_id, description, amount_cents, due_on) values
  ('20000000-0000-0000-0000-000000000001', 'Trimestrale dic–feb', 25000, current_date + 5),
  ('20000000-0000-0000-0000-000000000002', 'Mensile novembre', 9000, current_date - 20);
