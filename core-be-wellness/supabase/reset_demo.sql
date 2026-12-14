-- Pulizia prima della presentazione / della partenza vera.
-- Cancella TUTTI i clienti, i loro dati (schede, pagamenti, certificati, avvisi),
-- le lezioni generate, le note dello staff e tutti gli account tranne gli admin.
-- Restano: gli account admin, i trainer e l'orario settimanale.
-- Non si può annullare. Si esegue nello SQL Editor di Supabase.

begin;

delete from public.members;          -- con i clienti spariscono anche schede, pagamenti, certificati, avvisi, appuntamenti fissi
delete from public.notifications;
delete from public.sessions;         -- le lezioni si rigenerano da sole dall'orario
delete from public.staff_notes;
delete from public.receipt_counters; -- le ricevute ripartono da 0001

delete from auth.users u             -- tutti gli account tranne gli admin
 where not exists (
   select 1 from public.profiles p where p.id = u.id and p.role = 'admin'
 );

-- FACOLTATIVO: togli i due trattini dalle 2 righe qui sotto per cancellare
-- anche trainer e orario di prova, e reinserirli veri da "Orario".
-- delete from public.slots;
-- delete from public.trainers;

commit;

-- Controllo: deve restare solo il tuo account admin.
select u.email, p.role from auth.users u join public.profiles p on p.id = u.id;
