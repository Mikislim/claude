# Core Be Wellness · app

Gestionale per lo staff e app per i clienti della palestra Core Be Wellness.

- **Staff** (admin e trainer): calendario condiviso con un colore per trainer, lezioni fisse, schede di allenamento, clienti, pagamenti con ricevuta, certificati, avvisi, bacheca interna.
- **Clienti**: le proprie lezioni, gli allenamenti passati con la scheda, i pagamenti, il certificato e l'account. Un cliente non vede mai il calendario della palestra né gli altri clienti.

Stack: Next.js 16 (PWA installabile), Supabase (Postgres, login, file), hosting su Netlify, Vercel o Cloudflare.

## Come è fatta

| Cartella | Contenuto |
|---|---|
| `src/app/staff` | Gestionale: Oggi, Calendario, Lezione, Clienti, Pagamenti, Avvisi, Orario |
| `src/app/app` | App cliente: Home, Allenamenti, Pagamenti, Account |
| `src/app/staff/actions.ts` | Tutte le modifiche dello staff (ognuna verifica il ruolo) |
| `supabase/migrations` | Schema del database e regole di privacy (RLS) |
| `supabase/tests` | Test della privacy sul database |
| `supabase/templates` | Email di invito e recupero password, in italiano |

**Privacy:** le regole stanno nel database (Row Level Security), non solo nelle pagine. Anche chiamando le API a mano, un cliente legge solo i propri dati. `supabase/tests/rls_test.sql` lo verifica.

**Lezioni:** l'orario fisso settimanale (tabella `slots`, pagina *Orario*) genera le lezioni nel calendario con dentro i clienti fissi. Le modifiche di una singola data (ora, trainer, annullamento, cliente in più) si fanno sulla lezione, e i clienti ricevono un avviso automatico.

## Sviluppo in locale

Servono Node 20+ e Docker.

```bash
npm install
npx supabase start        # database, login, file ed email di prova in locale
npx supabase status -o env # copia URL e chiavi in .env.local (vedi .env.example)
node scripts/dev-users.mjs # crea admin, trainer e cliente di prova (password123)
npm run dev                # http://localhost:3000
```

Le email (inviti, recupero password) in locale arrivano su Mailpit: http://127.0.0.1:54324

Per ripartire da zero: `npx supabase db reset && node scripts/dev-users.mjs`.

Test della privacy, su un Postgres qualsiasi:

```bash
psql "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/supabase_stub.sql \
  -f supabase/migrations/20261214000000_init.sql -f supabase/tests/rls_test.sql
```

## Messa online

### 1. Supabase (dati)

1. Crea il progetto su supabase.com, **regione Europa (Frankfurt)**. Meglio con un'email della palestra, aggiungendo lo sviluppatore come membro.
2. Applica lo schema:
   ```bash
   npx supabase login
   npx supabase link --project-ref <id-progetto>
   npx supabase db push
   ```
3. In **Authentication → Sign In / Providers**: disattiva *Allow new users to sign up*. Si entra solo su invito.
4. In **Authentication → URL Configuration**: *Site URL* = indirizzo dell'app (es. `https://app.corebewellness.it`); aggiungi `https://app.corebewellness.it/**` ai *Redirect URLs*.
5. In **Authentication → Email Templates**: copia i testi di `supabase/templates/invite.html` e `recovery.html`.
6. In **Authentication → SMTP**: collega un servizio email (es. Resend, gratis fino a 3.000 email/mese). Il servizio email di base di Supabase manda pochissime email l'ora e non basta per gli inviti.
7. Primo amministratore: crea l'utente del titolare da **Authentication → Users → Invite**, poi nell'SQL Editor:
   ```sql
   update public.profiles set role = 'admin' where email = 'email-del-titolare';
   ```
   I trainer si invitano allo stesso modo, con `role = 'trainer'`, e si collegano alla loro riga:
   ```sql
   update public.trainers set profile_id = (select id from public.profiles where email = 'email-trainer') where name = 'Nome';
   ```

### 2. Hosting (app)

Collega il repository a Netlify, Vercel o Cloudflare:

- **Base directory:** `core-be-wellness`
- **Build command:** `npm run build`
- **Variabili d'ambiente:** quelle di `.env.example`, con le chiavi da Supabase → Project Settings → API Keys. `SUPABASE_SECRET_KEY` non va mai con il prefisso `NEXT_PUBLIC_`.

Il piano gratuito di Vercel (Hobby) non ammette uso commerciale: per un cliente pagante serve Vercel Pro, oppure il piano gratuito di Netlify o Cloudflare.

Per il dominio basta un record CNAME, es. `app.corebewellness.it`, verso l'hosting.

### 3. Backup

`.github/workflows/core-be-wellness-backup.yml` esporta ogni notte il database, lo **cifra** e lo conserva 30 giorni tra gli artifact di GitHub Actions. Segreti da impostare nel repository:

- `CBW_DB_URL`: stringa di connessione (Supabase → Connect → Session pooler)
- `CBW_BACKUP_PASSPHRASE`: passphrase lunga, da conservare anche altrove. Senza di lei i backup non si aprono.

Per ripristinare: `gpg -d cbw-AAAA-MM-GG.dump.gpg > db.dump` e poi `pg_restore`.

Il backup copre il database. I file dei certificati stanno nello Storage di Supabase e vanno scaricati a parte, oppure con il piano Pro.

## Non ancora fatto

- Invio delle notifiche anche via email e push. Oggi arrivano dentro l'app; preferenze e dati sono già pronti.
- Funzionamento offline della PWA.
- Fattura elettronica: l'app emette ricevute interne numerate; la fattura si fa con il software della palestra.
