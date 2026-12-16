import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dayLong, mondayOf, time } from "@/lib/format";
import { loadTrainers } from "@/lib/staff";
import { KIND_LABEL, type Member, type Session, type WorkoutCard } from "@/lib/types";
import { Flash, type FlashParams } from "@/components/Flash";
import { CardEditor } from "@/components/CardEditor";
import { addToSession, deleteSession, removeFromSession, setCancelled, updateSession } from "../../actions";
import { ConfirmButton } from "@/components/ConfirmButton";

export const metadata: Metadata = { title: "Lezione" };

export default async function SessionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: FlashParams }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  await requireStaff();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();

  const { data: s } = await supabase.from("sessions").select("*").eq("id", id).maybeSingle();
  if (!s) notFound();
  const session = s as Session;
  const [{ data: sm }, { data: cards }, { data: all }, tr] = await Promise.all([
    supabase.from("session_members").select("members(*)").eq("session_id", id),
    supabase.from("workout_cards").select("*").eq("session_id", id),
    supabase.from("members").select("id, full_name").is("archived_at", null).order("full_name"),
    loadTrainers(supabase),
  ]);
  const members = ((sm ?? []) as unknown as { members: Member }[]).map((r) => r.members).filter(Boolean)
    .sort((a, b) => a.full_name.localeCompare(b.full_name));
  const cardOf = new Map(((cards as WorkoutCard[] | null) ?? []).map((c) => [c.member_id, c]));
  const inIds = new Set(members.map((m) => m.id));
  const others = (all ?? []).filter((m) => !inIds.has(m.id));
  const t = tr.byId.get(session.trainer_id ?? "");
  const back = `/staff/lezione/${id}`;
  const full = members.length >= session.capacity;

  return (
    <>
      <Flash sp={sp} />
      <p><Link href={`/staff/calendario?w=${mondayOf(session.date)}`} className="small">← Calendario</Link></p>
      <div className="row between">
        <h1 style={{ textTransform: "capitalize" }}>
          <span className="dot" style={{ background: t?.color, width: 14, height: 14, marginRight: 8 }} />
          {dayLong(session.date)} · {time(session.start_time)}
        </h1>
        {session.cancelled && <span className="pill bad">Annullata</span>}
      </div>
      <p className="mute">{KIND_LABEL[session.kind]} · {t?.name ?? "senza trainer"} · {members.length}/{session.capacity} clienti</p>
      {session.note && <p className="msg ok">{session.note}</p>}

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", alignItems: "start" }}>
        <section>
          {members.length === 0 && <p className="empty">Nessun cliente in questa lezione.</p>}
          {members.map((m) => {
            const c = cardOf.get(m.id);
            return (
              <div key={m.id} className="card">
                <div className="row between">
                  <Link href={`/staff/clienti/${m.id}`}><b>{m.full_name}</b></Link>
                  <span className="row">
                    {c ? <span className="pill ok">Scheda inserita</span> : <span className="pill">Senza scheda</span>}
                    <form action={removeFromSession}>
                      <input type="hidden" name="session_id" value={id} />
                      <input type="hidden" name="member_id" value={m.id} />
                      <button className="link" title="Togli solo da questa data">Togli</button>
                    </form>
                  </span>
                </div>
                {(m.goal || m.limits) && (
                  <p className="small" style={{ marginTop: 6 }}>
                    {m.goal && <><b>Obiettivo:</b> {m.goal}<br /></>}
                    {m.limits && <><b>Attenzione:</b> {m.limits}</>}
                  </p>
                )}
                <details open={!c && !session.cancelled}>
                  <summary style={{ cursor: "pointer", fontWeight: 600, marginTop: 6 }}>{c ? "Modifica scheda" : "Inserisci scheda"}</summary>
                  <CardEditor sessionId={id} memberId={m.id} initial={c?.exercises ?? []} note={c?.note ?? null} back={back} />
                </details>
              </div>
            );
          })}

          {!full && others.length > 0 && (
            <form action={addToSession} className="card row">
              <input type="hidden" name="session_id" value={id} />
              <label style={{ flex: 1, margin: 0 }}>Aggiungi un cliente solo a questa data
                <select name="member_id">{others.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}</select>
              </label>
              <button style={{ alignSelf: "end" }}>Aggiungi</button>
            </form>
          )}
        </section>

        <section className="card">
          <h2>Modifica lezione</h2>
          <p className="mute small">Vale solo per questa data. I clienti iscritti ricevono un avviso.</p>
          <form action={updateSession}>
            <input type="hidden" name="id" value={id} />
            <label>Data<input type="date" name="date" defaultValue={session.date} required /></label>
            <label>Ora<input type="time" name="start_time" defaultValue={time(session.start_time)} required /></label>
            <label>Trainer
              <select name="trainer_id" defaultValue={session.trainer_id ?? ""}>
                {tr.list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </label>
            <label>Nota interna<input name="note" defaultValue={session.note ?? ""} maxLength={500} /></label>
            <button className="primary">Salva modifiche</button>
          </form>
          <form action={setCancelled} style={{ marginTop: 14 }}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="cancelled" value={session.cancelled ? "0" : "1"} />
            <button className={session.cancelled ? "" : "danger"}>{session.cancelled ? "Ripristina lezione" : "Annulla lezione"}</button>
          </form>
          {session.slot_id ? (
            <p className="small mute" style={{ marginTop: 10 }}>È una lezione dell&apos;orario fisso: per toglierla del tutto elimina l&apos;orario da <Link href="/staff/impostazioni">Orario</Link>.</p>
          ) : (
            <form action={deleteSession} style={{ marginTop: 10 }}>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="back" value={back} />
              <ConfirmButton message={`Eliminare questa lezione${members.length ? ` e le schede dei ${members.length} clienti` : ""}? Non si può annullare.`}>Elimina lezione</ConfirmButton>
            </form>
          )}
        </section>
      </div>
    </>
  );
}
