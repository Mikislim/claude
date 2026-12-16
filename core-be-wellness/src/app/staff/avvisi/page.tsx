import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { stamp } from "@/lib/format";
import { Flash, type FlashParams } from "@/components/Flash";
import { deleteNotice, sendNotice } from "../actions";
import { ConfirmButton } from "@/components/ConfirmButton";

export const metadata: Metadata = { title: "Avvisi" };

export default async function Notices({ searchParams }: { searchParams: FlashParams }) {
  const sp = await searchParams;
  await requireStaff();
  const supabase = await createClient();
  const [{ data: members }, { data: sent }] = await Promise.all([
    supabase.from("members").select("id, full_name").is("archived_at", null).not("profile_id", "is", null).order("full_name"),
    supabase.from("notifications").select("title, body, created_at").eq("kind", "notice").order("created_at", { ascending: false }).limit(200),
  ]);
  // Un avviso a tutti crea una notifica per cliente: le raggruppo per mostrarle una volta
  const seen = new Map<string, { title: string; body: string; created_at: string; n: number }>();
  for (const n of sent ?? []) {
    const k = n.title + "|" + n.body + "|" + new Date(n.created_at).toISOString().slice(0, 16);
    const prev = seen.get(k);
    if (prev) prev.n++;
    else seen.set(k, { ...n, n: 1 });
  }

  return (
    <>
      <Flash sp={sp} />
      <h1>Avvisi ai clienti</h1>
      <p className="mute">Arrivano nella home dell&apos;app dei clienti. Cambi di lezione, schede e pagamenti partono già da soli.</p>
      <section className="card">
        <form action={sendNotice}>
          <label>A chi
            <select name="to">
              <option value="">Tutti i clienti con l&apos;app ({members?.length ?? 0})</option>
              {(members ?? []).map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
            </select>
          </label>
          <label>Titolo<input name="title" required maxLength={120} placeholder="Es. Chiusura per le feste" /></label>
          <label>Messaggio<textarea name="body" maxLength={1000} placeholder="Es. La palestra resta chiusa dal 24 al 26 dicembre." /></label>
          <button className="primary">Invia avviso</button>
        </form>
      </section>
      <section className="card">
        <h2>Inviati di recente</h2>
        {seen.size === 0 ? <p className="empty">Nessun avviso inviato.</p> : (
          <ul className="list">
            {[...seen.values()].map((n, i) => (
              <li key={i} className="row between" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
                <div><b>{n.title}</b><br /><span className="small">{n.body}</span><br /><span className="mute small">{stamp(n.created_at)} · {n.n} {n.n === 1 ? "cliente" : "clienti"}</span></div>
                <form action={deleteNotice}>
                  <input type="hidden" name="title" value={n.title} />
                  <input type="hidden" name="body" value={n.body ?? ""} />
                  <input type="hidden" name="at" value={new Date(n.created_at).toISOString().slice(0, 16) + ":00Z"} />
                  <ConfirmButton message="Ritirare questo avviso? Sparisce dall'app di tutti i clienti che l'hanno ricevuto.">Elimina</ConfirmButton>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
