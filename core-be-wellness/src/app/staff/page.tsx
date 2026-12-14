import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { addDays, dayLong, stamp, time, todayISO } from "@/lib/format";
import { ensureSessions, loadTrainers } from "@/lib/staff";
import { KIND_LABEL, type Session } from "@/lib/types";
import { Flash, type FlashParams } from "@/components/Flash";
import { addNote, deleteNote, reviewCert } from "./actions";

export default async function Today({ searchParams }: { searchParams: FlashParams }) {
  const sp = await searchParams;
  await requireStaff();
  const supabase = await createClient();
  const today = todayISO();
  await ensureSessions(supabase, today, addDays(today, 7));

  // Se oggi è chiuso (domenica) mostra il primo giorno con lezioni
  let day = today;
  for (let i = 0; i < 7; i++) {
    const { count } = await supabase.from("sessions").select("id", { count: "exact", head: true }).eq("date", addDays(today, i));
    if (count) { day = addDays(today, i); break; }
  }

  const [{ data: sess }, { data: sm }, { data: cards }, tr, { data: pending }, { data: notes }] = await Promise.all([
    supabase.from("sessions").select("*").eq("date", day).order("start_time"),
    supabase.from("session_members").select("session_id, members(id, full_name), sessions!inner(date)").eq("sessions.date", day),
    supabase.from("workout_cards").select("session_id, member_id, sessions!inner(date)").eq("sessions.date", day),
    loadTrainers(supabase),
    supabase.from("certificates").select("id, file_path, expires_on, members(id, full_name)").eq("status", "pending").order("uploaded_at"),
    supabase.from("staff_notes").select("id, body, created_at, profiles(full_name, email)").order("created_at", { ascending: false }).limit(20),
  ]);
  const sessions = (sess as Session[] | null) ?? [];
  const ids = new Set(sessions.map((s) => s.id));
  const who = new Map<string, { id: string; full_name: string }[]>();
  for (const r of (sm ?? []) as unknown as { session_id: string; members: { id: string; full_name: string } }[]) {
    if (!ids.has(r.session_id) || !r.members) continue;
    who.set(r.session_id, [...(who.get(r.session_id) ?? []), r.members]);
  }
  const hasCard = new Set((cards ?? []).map((c) => c.session_id + c.member_id));
  const certs = await Promise.all(
    ((pending ?? []) as unknown as { id: string; file_path: string; expires_on: string | null; members: { id: string; full_name: string } }[])
      .map(async (c) => ({ ...c, url: (await supabase.storage.from("certificates").createSignedUrl(c.file_path, 600)).data?.signedUrl })),
  );

  return (
    <>
      <Flash sp={sp} />
      <h1 style={{ textTransform: "capitalize" }}>{day === today ? "Oggi" : "Prossimo giorno"} · {dayLong(day)}</h1>
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", alignItems: "start" }}>
        <section>
          {sessions.length === 0 && <p className="empty">Nessuna lezione in programma.</p>}
          {sessions.map((s) => {
            const t = tr.byId.get(s.trainer_id ?? "");
            const ppl = who.get(s.id) ?? [];
            return (
              <Link key={s.id} href={`/staff/lezione/${s.id}`} className={`ev ${s.cancelled ? "off" : ""}`} style={{ "--c": t?.color } as React.CSSProperties}>
                <div className="row between">
                  <b>{time(s.start_time)} · {KIND_LABEL[s.kind]}</b>
                  <span className="small mute">{t?.name ?? "Senza trainer"} · {ppl.length}/{s.capacity}</span>
                </div>
                <div className="small" style={{ marginTop: 4 }}>
                  {ppl.length === 0 ? <span className="mute">Nessun cliente</span> : ppl.map((p, i) => (
                    <span key={p.id}>{i > 0 && ", "}{p.full_name}{hasCard.has(s.id + p.id) && " ✓"}</span>
                  ))}
                </div>
              </Link>
            );
          })}
          <p className="mute small">✓ = scheda già inserita</p>
        </section>

        <section>
          {certs.length > 0 && (
            <div className="card">
              <h2>Certificati da controllare</h2>
              <ul className="list">
                {certs.map((c) => (
                  <li key={c.id}>
                    <div className="row between">
                      <Link href={`/staff/clienti/${c.members.id}`}><b>{c.members.full_name}</b></Link>
                      {c.url && <a href={c.url} target="_blank" rel="noreferrer" className="small">Apri file</a>}
                    </div>
                    <form action={reviewCert} className="row" style={{ marginTop: 8 }}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="date" name="expires_on" defaultValue={c.expires_on ?? ""} style={{ width: 160 }} aria-label="Scadenza" />
                      <button className="primary" name="status" value="approved">Approva</button>
                      <button className="danger" name="status" value="rejected">Rifiuta</button>
                    </form>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="card">
            <h2>Bacheca dello staff</h2>
            <p className="mute small">Visibile solo a trainer e admin.</p>
            <form action={addNote} className="stack">
              <textarea name="body" placeholder="Es. martedì apro io alle 6:45" required maxLength={2000} />
              <button className="primary">Pubblica</button>
            </form>
            <ul className="list" style={{ marginTop: 10 }}>
              {((notes ?? []) as unknown as { id: string; body: string; created_at: string; profiles: { full_name: string; email: string } | null }[]).map((n) => (
                <li key={n.id}>
                  <p style={{ whiteSpace: "pre-wrap" }}>{n.body}</p>
                  <div className="row between small mute">
                    <span>{n.profiles?.full_name || n.profiles?.email} · {stamp(n.created_at)}</span>
                    <form action={deleteNote}><input type="hidden" name="id" value={n.id} /><button className="link">Elimina</button></form>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </>
  );
}
