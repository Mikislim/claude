"use server";
// Tutte le modifiche dello staff. Ogni azione verifica il ruolo; in più il
// database applica le regole RLS, quindi un cliente non può comunque usarle.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { createClient, createSecretClient } from "@/lib/supabase/server";
import { isISODate, parseEuro, todayISO } from "@/lib/format";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const COLOR = /^#[0-9a-fA-F]{6}$/;

const str = (f: FormData, k: string, max = 500) => String(f.get(k) ?? "").trim().slice(0, max);
const opt = (f: FormData, k: string, max = 500) => str(f, k, max) || null;
function id(f: FormData, k: string): string {
  const v = str(f, k, 40);
  if (!UUID.test(v)) throw new Error("Identificativo non valido");
  return v;
}

function back(f: FormData, fallback: string, msg: { ok?: string; err?: string }): never {
  const b = str(f, "back", 300);
  const path = b.startsWith("/staff") && !b.startsWith("//") ? b : fallback;
  const url = new URL(path, "http://x");
  url.searchParams.delete("ok");
  url.searchParams.delete("err");
  for (const [k, v] of Object.entries(msg)) if (v) url.searchParams.set(k, v);
  revalidatePath("/", "layout");
  redirect(url.pathname + url.search);
}

async function db() {
  const me = await requireStaff();
  return { me, supabase: await createClient() };
}

// ── Bacheca ──
export async function addNote(f: FormData) {
  const { me, supabase } = await db();
  const body = str(f, "body", 2000);
  if (body) await supabase.from("staff_notes").insert({ author_id: me.userId, body });
  back(f, "/staff", {});
}

export async function deleteNote(f: FormData) {
  const { supabase } = await db();
  await supabase.from("staff_notes").delete().eq("id", id(f, "id"));
  back(f, "/staff", {});
}

// ── Clienti ──
export async function saveMember(f: FormData) {
  const { supabase } = await db();
  const full_name = str(f, "full_name", 120);
  if (!full_name) back(f, "/staff/clienti", { err: "Il nome è obbligatorio." });
  const expires = str(f, "plan_expires_on", 10);
  const coach = str(f, "coach_id", 40);
  const row = {
    full_name,
    email: opt(f, "email", 200)?.toLowerCase() ?? null,
    phone: opt(f, "phone", 40),
    plan: opt(f, "plan", 80),
    plan_expires_on: isISODate(expires) ? expires : null,
    goal: opt(f, "goal", 1000),
    limits: opt(f, "limits", 1000),
    coach_id: UUID.test(coach) ? coach : null,
  };
  const existing = str(f, "id", 40);
  if (UUID.test(existing)) {
    const { error } = await supabase.from("members").update(row).eq("id", existing);
    back(f, `/staff/clienti/${existing}`, error ? { err: dupMsg(error.code) } : { ok: "Dati salvati." });
  }
  const { data, error } = await supabase.from("members").insert(row).select("id").single();
  if (error || !data) back(f, "/staff/clienti", { err: dupMsg(error?.code) });
  redirect(`/staff/clienti/${data.id}?ok=${encodeURIComponent("Cliente creato.")}`);
}

const dupMsg = (code?: string) =>
  code === "23505" ? "Esiste già un cliente con questa email." : "Salvataggio non riuscito.";

export async function inviteMember(f: FormData) {
  const { supabase } = await db();
  const memberId = id(f, "id");
  const { data: m } = await supabase.from("members").select("email, full_name, profile_id").eq("id", memberId).single();
  if (!m?.email) back(f, `/staff/clienti/${memberId}`, { err: "Serve un'email per invitare il cliente." });
  if (m.profile_id) back(f, `/staff/clienti/${memberId}`, { err: "Il cliente ha già un account." });

  if (!process.env.SUPABASE_SECRET_KEY) back(f, `/staff/clienti/${memberId}`, { err: "Manca la chiave SUPABASE_SECRET_KEY su Vercel." });
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const { error } = await createSecretClient().auth.admin.inviteUserByEmail(m.email, {
    data: { full_name: m.full_name },
    redirectTo: `${site}/auth/confirm?next=/imposta-password`,
  });
  back(f, `/staff/clienti/${memberId}`, error
    ? { err: "Invito non inviato: " + error.message }
    : { ok: `Invito inviato a ${m.email}.` });
}

export async function archiveMember(f: FormData) {
  const { supabase } = await db();
  const memberId = id(f, "id");
  await supabase.from("members").update({ archived_at: new Date().toISOString() }).eq("id", memberId);
  // Toglie il cliente dalle lezioni future già in calendario
  const { data: future } = await supabase.from("sessions").select("id").gte("date", todayISO());
  const ids = (future ?? []).map((s) => s.id);
  if (ids.length) await supabase.from("session_members").delete().eq("member_id", memberId).in("session_id", ids);
  back(f, `/staff/clienti/${memberId}`, { ok: "Cliente archiviato. I dati restano consultabili." });
}

export async function unarchiveMember(f: FormData) {
  const { supabase } = await db();
  const memberId = id(f, "id");
  await supabase.from("members").update({ archived_at: null }).eq("id", memberId);
  back(f, `/staff/clienti/${memberId}`, { ok: "Cliente riattivato." });
}

export async function archiveInactive(f: FormData) {
  const { supabase } = await db();
  const ids = f.getAll("ids").map(String).filter((v) => UUID.test(v));
  if (ids.length) await supabase.from("members").update({ archived_at: new Date().toISOString() }).in("id", ids).is("archived_at", null);
  back(f, "/staff/clienti", { ok: `${ids.length} clienti archiviati.` });
}

export async function deleteMember(f: FormData) {
  const { supabase } = await db();
  const memberId = id(f, "id");
  if (str(f, "confirm") !== "ELIMINA") back(f, `/staff/clienti/${memberId}`, { err: "Per eliminare scrivi ELIMINA." });
  const { data: m } = await supabase.from("members").select("profile_id").eq("id", memberId).single();
  const { data: files } = await supabase.storage.from("certificates").list(memberId);
  if (files?.length) await supabase.storage.from("certificates").remove(files.map((x) => `${memberId}/${x.name}`));
  await supabase.from("members").delete().eq("id", memberId);
  if (m?.profile_id) await createSecretClient().auth.admin.deleteUser(m.profile_id);
  redirect(`/staff/clienti?ok=${encodeURIComponent("Cliente eliminato definitivamente.")}`);
}

// ── Appuntamenti fissi ──
export async function addFixed(f: FormData) {
  const { supabase } = await db();
  const memberId = id(f, "member_id");
  const slotId = id(f, "slot_id");
  const [{ data: slot }, { count }] = await Promise.all([
    supabase.from("slots").select("capacity").eq("id", slotId).single(),
    supabase.from("slot_members").select("member_id", { count: "exact", head: true }).eq("slot_id", slotId),
  ]);
  if (!slot) back(f, `/staff/clienti/${memberId}`, { err: "Orario non trovato." });
  if ((count ?? 0) >= slot.capacity) back(f, `/staff/clienti/${memberId}`, { err: "Questo orario è al completo." });

  const today = todayISO();
  const { error } = await supabase.from("slot_members").insert({ slot_id: slotId, member_id: memberId, since: today });
  if (error) back(f, `/staff/clienti/${memberId}`, { err: "Il cliente ha già questo appuntamento." });
  // Aggiunge il cliente anche alle lezioni future già create da questo orario
  const { data: future } = await supabase.from("sessions").select("id").eq("slot_id", slotId).gte("date", today);
  if (future?.length) {
    await supabase.from("session_members").upsert(future.map((s) => ({ session_id: s.id, member_id: memberId })), { ignoreDuplicates: true });
  }
  back(f, `/staff/clienti/${memberId}`, { ok: "Appuntamento fisso aggiunto." });
}

export async function removeFixed(f: FormData) {
  const { supabase } = await db();
  const memberId = id(f, "member_id");
  const slotId = id(f, "slot_id");
  await supabase.from("slot_members").delete().eq("slot_id", slotId).eq("member_id", memberId);
  const { data: future } = await supabase.from("sessions").select("id").eq("slot_id", slotId).gte("date", todayISO());
  const ids = (future ?? []).map((s) => s.id);
  if (ids.length) await supabase.from("session_members").delete().eq("member_id", memberId).in("session_id", ids);
  back(f, `/staff/clienti/${memberId}`, { ok: "Appuntamento fisso tolto." });
}

// ── Pagamenti ──
export async function addCharge(f: FormData) {
  const { supabase } = await db();
  const memberId = id(f, "member_id");
  const cents = parseEuro(str(f, "amount", 20));
  const description = str(f, "description", 200);
  const due = str(f, "due_on", 10);
  if (!cents || !description) back(f, `/staff/clienti/${memberId}`, { err: "Servono descrizione e importo valido." });
  await supabase.from("charges").insert({
    member_id: memberId, description, amount_cents: cents, due_on: isISODate(due) ? due : todayISO(),
  });
  back(f, `/staff/clienti/${memberId}`, { ok: "Pagamento aggiunto: il cliente riceve l'avviso." });
}

export async function markPaid(f: FormData) {
  const { supabase } = await db();
  const { data, error } = await supabase.rpc("mark_charge_paid", { p_charge: id(f, "id") });
  back(f, "/staff/pagamenti", error ? { err: "Registrazione non riuscita." } : { ok: `Pagato. Ricevuta n. ${data}.` });
}

export async function deleteCharge(f: FormData) {
  const { supabase } = await db();
  await supabase.from("charges").delete().eq("id", id(f, "id")).is("paid_at", null);
  back(f, "/staff/pagamenti", { ok: "Pagamento tolto." });
}

// ── Certificati ──
export async function reviewCert(f: FormData) {
  const { supabase } = await db();
  const status = str(f, "status") === "approved" ? "approved" : "rejected";
  const expires = str(f, "expires_on", 10);
  const certId = id(f, "id");
  const { data: c } = await supabase.from("certificates")
    .update({ status, reviewed_at: new Date().toISOString(), ...(isISODate(expires) ? { expires_on: expires } : {}) })
    .eq("id", certId).select("member_id").single();
  if (c) {
    await supabase.from("notifications").insert({
      member_id: c.member_id, kind: "certificate",
      title: status === "approved" ? "Certificato approvato" : "Certificato da ricaricare",
      body: status === "approved" ? "Il tuo certificato medico è in regola." : "Il file non è valido: caricane uno nuovo dall'area Account.",
    });
  }
  back(f, "/staff", { ok: status === "approved" ? "Certificato approvato." : "Certificato rifiutato." });
}

// ── Lezioni ──
export async function createSession(f: FormData) {
  const { supabase } = await db();
  const date = str(f, "date", 10);
  const t = str(f, "start_time", 5);
  const kind = str(f, "kind") === "personal" ? "personal" : "small";
  const trainer = str(f, "trainer_id", 40);
  if (!isISODate(date) || !TIME.test(t)) back(f, "/staff/calendario", { err: "Data o ora non valida." });
  const { data, error } = await supabase.from("sessions").insert({
    date, start_time: t, kind, capacity: kind === "personal" ? 1 : 6, trainer_id: UUID.test(trainer) ? trainer : null,
  }).select("id").single();
  if (error || !data) back(f, "/staff/calendario", { err: "Lezione non creata." });
  redirect(`/staff/lezione/${data.id}?ok=${encodeURIComponent("Lezione creata.")}`);
}

export async function updateSession(f: FormData) {
  const { supabase } = await db();
  const sid = id(f, "id");
  const date = str(f, "date", 10);
  const t = str(f, "start_time", 5);
  const trainer = str(f, "trainer_id", 40);
  if (!isISODate(date) || !TIME.test(t)) back(f, `/staff/lezione/${sid}`, { err: "Data o ora non valida." });
  await supabase.from("sessions").update({
    date, start_time: t, trainer_id: UUID.test(trainer) ? trainer : null, note: opt(f, "note", 500),
  }).eq("id", sid);
  back(f, `/staff/lezione/${sid}`, { ok: "Lezione aggiornata. I clienti ricevono l'avviso se cambiano data, ora o trainer." });
}

export async function setCancelled(f: FormData) {
  const { supabase } = await db();
  const sid = id(f, "id");
  const cancelled = str(f, "cancelled") === "1";
  await supabase.from("sessions").update({ cancelled }).eq("id", sid);
  back(f, `/staff/lezione/${sid}`, { ok: cancelled ? "Lezione annullata, clienti avvisati." : "Lezione ripristinata, clienti avvisati." });
}

export async function addToSession(f: FormData) {
  const { supabase } = await db();
  const sid = id(f, "session_id");
  const memberId = id(f, "member_id");
  const [{ data: s }, { count }] = await Promise.all([
    supabase.from("sessions").select("capacity, date, start_time").eq("id", sid).single(),
    supabase.from("session_members").select("member_id", { count: "exact", head: true }).eq("session_id", sid),
  ]);
  if (!s) back(f, `/staff/lezione/${sid}`, { err: "Lezione non trovata." });
  if ((count ?? 0) >= s.capacity) back(f, `/staff/lezione/${sid}`, { err: "Lezione al completo." });
  const { error } = await supabase.from("session_members").insert({ session_id: sid, member_id: memberId });
  if (!error) {
    await supabase.from("notifications").insert({
      member_id: memberId, kind: "session", title: "Nuova lezione in calendario",
      body: `${s.date.split("-").reverse().join("/")} alle ${s.start_time.slice(0, 5)}`,
    });
  }
  back(f, `/staff/lezione/${sid}`, error ? { err: "Il cliente è già in questa lezione." } : { ok: "Cliente aggiunto a questa data." });
}

export async function removeFromSession(f: FormData) {
  const { supabase } = await db();
  const sid = id(f, "session_id");
  const memberId = id(f, "member_id");
  const { data: s } = await supabase.from("sessions").select("date, start_time").eq("id", sid).single();
  await supabase.from("session_members").delete().eq("session_id", sid).eq("member_id", memberId);
  if (s) {
    await supabase.from("notifications").insert({
      member_id: memberId, kind: "session", title: "Lezione tolta dal calendario",
      body: `${s.date.split("-").reverse().join("/")} alle ${s.start_time.slice(0, 5)}`,
    });
  }
  back(f, `/staff/lezione/${sid}`, { ok: "Cliente tolto da questa data." });
}

export async function saveCard(f: FormData) {
  const { me, supabase } = await db();
  const sid = id(f, "session_id");
  const memberId = id(f, "member_id");
  const n = f.getAll("n").map(String), sr = f.getAll("sr").map(String), kg = f.getAll("kg").map(String);
  const exercises = n
    .map((name, i) => ({ n: name.trim().slice(0, 80), sr: (sr[i] ?? "").trim().slice(0, 30), kg: (kg[i] ?? "").trim().slice(0, 30) }))
    .filter((e) => e.n)
    .slice(0, 40);
  const note = opt(f, "note", 1000);
  if (!exercises.length && !note) back(f, `/staff/lezione/${sid}`, { err: "La scheda è vuota." });
  const { error } = await supabase.from("workout_cards").upsert(
    { session_id: sid, member_id: memberId, exercises, note, trainer_id: me.trainerId, updated_at: new Date().toISOString() },
    { onConflict: "session_id,member_id" },
  );
  back(f, `/staff/lezione/${sid}`, error ? { err: "Scheda non salvata." } : { ok: "Scheda salvata: il cliente la vede nella sua app." });
}

// ── Avvisi ──
export async function sendNotice(f: FormData) {
  const { supabase } = await db();
  const title = str(f, "title", 120);
  const body = str(f, "body", 1000);
  const to = str(f, "to", 40);
  if (!title) back(f, "/staff/avvisi", { err: "Scrivi un titolo." });

  let q = supabase.from("members").select("id").is("archived_at", null).not("profile_id", "is", null);
  if (UUID.test(to)) q = q.eq("id", to);
  const { data: rcpt } = await q;
  if (!rcpt?.length) back(f, "/staff/avvisi", { err: "Nessun destinatario con l'app attiva." });
  await supabase.from("notifications").insert(rcpt.map((m) => ({ member_id: m.id, kind: "notice", title, body })));
  back(f, "/staff/avvisi", { ok: `Avviso inviato a ${rcpt.length} ${rcpt.length === 1 ? "cliente" : "clienti"}.` });
}

// ── Impostazioni: trainer e orario fisso ──
export async function saveTrainer(f: FormData) {
  const { supabase } = await db();
  const name = str(f, "name", 60);
  const color = str(f, "color", 7);
  if (!name || !COLOR.test(color)) back(f, "/staff/impostazioni", { err: "Nome e colore sono obbligatori." });
  const existing = str(f, "id", 40);
  const row = { name, color, active: f.get("active") !== null || !UUID.test(existing) };
  const { error } = UUID.test(existing)
    ? await supabase.from("trainers").update(row).eq("id", existing)
    : await supabase.from("trainers").insert(row);
  back(f, "/staff/impostazioni", error ? { err: "Solo l'amministratore può modificare i trainer." } : { ok: "Trainer salvato." });
}

export async function saveSlot(f: FormData) {
  const { supabase } = await db();
  const weekday = Number(str(f, "weekday", 1));
  const t = str(f, "start_time", 5);
  const kind = str(f, "kind") === "personal" ? "personal" : "small";
  const trainer = str(f, "trainer_id", 40);
  if (!(weekday >= 1 && weekday <= 7) || !TIME.test(t)) back(f, "/staff/impostazioni", { err: "Giorno o ora non validi." });
  await supabase.from("slots").insert({
    weekday, start_time: t, kind, capacity: kind === "personal" ? 1 : 6, trainer_id: UUID.test(trainer) ? trainer : null,
  });
  back(f, "/staff/impostazioni", { ok: "Orario aggiunto." });
}

export async function toggleSlot(f: FormData) {
  const { supabase } = await db();
  await supabase.from("slots").update({ active: str(f, "active") === "1" }).eq("id", id(f, "id"));
  back(f, "/staff/impostazioni", { ok: "Orario aggiornato." });
}

export async function setSlotTrainer(f: FormData) {
  const { supabase } = await db();
  const trainer = str(f, "trainer_id", 40);
  await supabase.from("slots").update({ trainer_id: UUID.test(trainer) ? trainer : null }).eq("id", id(f, "id"));
  back(f, "/staff/impostazioni", { ok: "Trainer dell'orario aggiornato (vale per le settimane non ancora create)." });
}

// ── Accesso creato dallo staff (senza email) ──
export type AccessResult = { password?: string; email?: string; error?: string };

const PW_CHARS = "abcdefghjkmnpqrstuvwxyz23456789"; // niente caratteri che si confondono (l, 1, o, 0…)
function tempPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const s = Array.from(bytes, (b) => PW_CHARS[b % PW_CHARS.length]).join("");
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}

/**
 * Crea l'account del cliente (o gli dà una nuova password temporanea se l'account
 * esiste già, anche se creato da un invito non completato). La password viene
 * mostrata una volta allo staff e va cambiata dal cliente al primo accesso.
 */
export async function createAccess(memberId: string): Promise<AccessResult> {
  await requireStaff();
  if (!UUID.test(memberId)) return { error: "Cliente non valido." };
  const supabase = await createClient();
  const { data: m } = await supabase.from("members").select("email, full_name, profile_id").eq("id", memberId).single();
  if (!m) return { error: "Cliente non trovato." };
  if (!m.email) return { error: "Aggiungi prima l'email del cliente nei suoi dati: sarà il suo nome utente." };
  if (!process.env.SUPABASE_SECRET_KEY) {
    return { error: "Manca la chiave SUPABASE_SECRET_KEY nelle variabili d'ambiente di Vercel: aggiungila e ripubblica l'app." };
  }

  const admin = createSecretClient();
  const password = tempPassword();
  const meta = { full_name: m.full_name, must_change_password: true };
  const email = m.email.toLowerCase();

  let userId: string | null = m.profile_id;
  if (!userId) {
    const { data: list, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
    if (error) return { error: "Non riesco a leggere gli account: " + error.message };
    userId = list.users.find((u) => u.email?.toLowerCase() === email)?.id ?? null;
  }

  if (userId) {
    const { data: prof } = await admin.from("profiles").select("role").eq("id", userId).maybeSingle();
    if (prof && prof.role !== "client") return { error: "Questa email appartiene a un account dello staff." };
    const { error } = await admin.auth.admin.updateUserById(userId, { password, email_confirm: true, user_metadata: meta });
    if (error) return { error: "Password non impostata: " + error.message };
    if (!m.profile_id) {
      const { error: linkErr } = await admin.from("members").update({ profile_id: userId }).eq("id", memberId);
      if (linkErr) return { error: "Questo account è già collegato a un altro cliente." };
    }
  } else {
    const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: meta });
    if (error) return { error: "Account non creato: " + error.message };
  }

  revalidatePath("/staff", "layout");
  return { password, email };
}

// ── Accesso al gestionale per i trainer (solo admin) ──
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Dà a un trainer l'accesso al gestionale con una password temporanea.
 * Con `asAdmin` il trainer diventa anche amministratore. Se l'account esiste
 * già, aggiorna il ruolo e genera una nuova password temporanea.
 */
export async function createStaffAccess(trainerId: string, rawEmail: string, asAdmin: boolean): Promise<AccessResult> {
  const me = await requireStaff();
  if (me.role !== "admin") return { error: "Solo l'amministratore può dare accesso al gestionale." };
  if (!UUID.test(trainerId)) return { error: "Trainer non valido." };
  const email = String(rawEmail ?? "").trim().toLowerCase().slice(0, 200);
  if (!EMAIL.test(email)) return { error: "Scrivi un'email valida: sarà il nome utente del trainer." };
  if (!process.env.SUPABASE_SECRET_KEY) {
    return { error: "Manca la chiave SUPABASE_SECRET_KEY nelle variabili d'ambiente di Vercel: aggiungila e ripubblica l'app." };
  }

  const admin = createSecretClient();
  const { data: t } = await admin.from("trainers").select("id, name, profile_id").eq("id", trainerId).single();
  if (!t) return { error: "Trainer non trovato." };

  const { data: member } = await admin.from("members").select("id").ilike("email", email.replace(/[\\%_]/g, "\\$&")).maybeSingle();
  if (member) return { error: "Questa email è di una scheda cliente: per il trainer usa un'altra email." };

  const { data: list, error: listErr } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (listErr) return { error: "Non riesco a leggere gli account: " + listErr.message };
  let userId = list.users.find((u) => u.email?.toLowerCase() === email)?.id ?? null;

  if (userId === me.userId && !asAdmin) return { error: "Non puoi togliere a te stesso il ruolo di amministratore." };
  if (userId) {
    const { data: other } = await admin.from("trainers").select("name").eq("profile_id", userId).neq("id", trainerId).maybeSingle();
    if (other) return { error: `Questa email è già l'accesso di ${other.name}.` };
  }

  const password = tempPassword();
  const meta = { full_name: t.name, must_change_password: true };
  if (userId) {
    const { error } = await admin.auth.admin.updateUserById(userId, { password, email_confirm: true, user_metadata: meta });
    if (error) return { error: "Password non impostata: " + error.message };
  } else {
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: meta });
    if (error || !data.user) return { error: "Account non creato: " + (error?.message ?? "errore sconosciuto") };
    userId = data.user.id;
  }

  // Se il trainer aveva un altro account, quello torna senza accesso al gestionale.
  if (t.profile_id && t.profile_id !== userId && t.profile_id !== me.userId) {
    await admin.from("profiles").update({ role: "client" }).eq("id", t.profile_id);
  }
  const { error: roleErr } = await admin.from("profiles")
    .update({ role: asAdmin ? "admin" : "trainer", full_name: t.name }).eq("id", userId);
  if (roleErr) return { error: "Ruolo non salvato: " + roleErr.message };
  const { error: linkErr } = await admin.from("trainers").update({ profile_id: userId }).eq("id", trainerId);
  if (linkErr) return { error: "Account non collegato al trainer: " + linkErr.message };

  revalidatePath("/staff", "layout");
  return { password, email };
}

/** Toglie l'accesso al gestionale a un trainer: l'account viene eliminato, lo storico resta. */
export async function revokeStaffAccess(trainerId: string): Promise<AccessResult> {
  const me = await requireStaff();
  if (me.role !== "admin") return { error: "Solo l'amministratore può togliere l'accesso." };
  if (!UUID.test(trainerId)) return { error: "Trainer non valido." };
  if (!process.env.SUPABASE_SECRET_KEY) return { error: "Manca la chiave SUPABASE_SECRET_KEY su Vercel." };
  const admin = createSecretClient();
  const { data: t } = await admin.from("trainers").select("profile_id").eq("id", trainerId).single();
  if (!t?.profile_id) return { error: "Questo trainer non ha un accesso." };
  if (t.profile_id === me.userId) return { error: "Non puoi togliere l'accesso a te stesso." };
  const { error } = await admin.auth.admin.deleteUser(t.profile_id);
  if (error) return { error: "Accesso non tolto: " + error.message };
  revalidatePath("/staff", "layout");
  return {};
}

// ── Eliminazioni di cose create per sbaglio ──
const itDate = (d: string) => d.split("-").reverse().join("/");

/** Elimina una lezione extra. Quelle dell'orario fisso si annullano (si ricreerebbero da sole). */
export async function deleteSession(f: FormData) {
  const { supabase } = await db();
  const sid = id(f, "id");
  const { data: s } = await supabase.from("sessions").select("slot_id, date, start_time, cancelled").eq("id", sid).single();
  if (!s) back(f, "/staff/calendario", { err: "Lezione non trovata." });
  if (s.slot_id) back(f, `/staff/lezione/${sid}`, { err: "È una lezione dell'orario fisso: usa Annulla lezione, oppure togli l'orario da Orario." });
  const { data: sm } = await supabase.from("session_members").select("member_id").eq("session_id", sid);
  const { error } = await supabase.from("sessions").delete().eq("id", sid);
  if (error) back(f, `/staff/lezione/${sid}`, { err: "Lezione non eliminata." });
  if (!s.cancelled && s.date >= todayISO() && sm?.length) {
    await supabase.from("notifications").insert(sm.map((r) => ({
      member_id: r.member_id, kind: "session", title: "Lezione tolta dal calendario", body: `${itDate(s.date)} alle ${s.start_time.slice(0, 5)}`,
    })));
  }
  redirect(`/staff/calendario?ok=${encodeURIComponent("Lezione eliminata.")}`);
}

/** Elimina un orario fisso: spariscono le sue lezioni future senza schede, quelle passate restano nello storico. */
export async function deleteSlot(f: FormData) {
  const { supabase } = await db();
  const slotId = id(f, "id");
  const { data: future } = await supabase.from("sessions").select("id").eq("slot_id", slotId).gte("date", todayISO());
  const ids = (future ?? []).map((r) => r.id);
  if (ids.length) {
    const { data: withCards } = await supabase.from("workout_cards").select("session_id").in("session_id", ids);
    const keep = new Set((withCards ?? []).map((r) => r.session_id));
    const drop = ids.filter((x) => !keep.has(x));
    if (drop.length) await supabase.from("sessions").delete().in("id", drop);
  }
  const { error } = await supabase.from("slots").delete().eq("id", slotId);
  back(f, "/staff/impostazioni", error ? { err: "Orario non eliminato." } : { ok: "Orario eliminato. Le lezioni già fatte restano nello storico." });
}

/** Elimina un trainer (solo admin). Le sue lezioni restano, senza trainer; il suo accesso viene tolto. */
export async function deleteTrainer(f: FormData) {
  const { me, supabase } = await db();
  if (me.role !== "admin") back(f, "/staff/impostazioni", { err: "Solo l'amministratore può eliminare i trainer." });
  const tid = id(f, "id");
  const { data: t } = await supabase.from("trainers").select("profile_id").eq("id", tid).single();
  if (!t) back(f, "/staff/impostazioni", { err: "Trainer non trovato." });
  if (t.profile_id === me.userId) back(f, "/staff/impostazioni", { err: "Questo trainer sei tu: non puoi eliminarlo." });
  if (t.profile_id) {
    if (!process.env.SUPABASE_SECRET_KEY) back(f, "/staff/impostazioni", { err: "Manca la chiave SUPABASE_SECRET_KEY su Vercel: senza non posso togliere l'accesso del trainer." });
    const { error } = await createSecretClient().auth.admin.deleteUser(t.profile_id);
    if (error) back(f, "/staff/impostazioni", { err: "Accesso del trainer non tolto: " + error.message });
  }
  const { error } = await supabase.from("trainers").delete().eq("id", tid);
  back(f, "/staff/impostazioni", error
    ? { err: "Trainer non eliminato." }
    : { ok: "Trainer eliminato. Le sue lezioni e i suoi orari restano senza trainer: assegnali a un altro." });
}

/** Ritira un avviso inviato: sparisce dall'app di tutti i clienti che l'avevano ricevuto. */
export async function deleteNotice(f: FormData) {
  const { supabase } = await db();
  const title = str(f, "title", 120);
  const body = str(f, "body", 1000);
  const at = str(f, "at", 40);
  const start = new Date(at);
  if (!title || isNaN(start.getTime())) back(f, "/staff/avvisi", { err: "Avviso non valido." });
  const end = new Date(start.getTime() + 60_000);
  const { error } = await supabase.from("notifications").delete()
    .eq("kind", "notice").eq("title", title).eq("body", body)
    .gte("created_at", start.toISOString()).lt("created_at", end.toISOString());
  back(f, "/staff/avvisi", error ? { err: "Avviso non eliminato." } : { ok: "Avviso ritirato: non lo vede più nessuno." });
}
