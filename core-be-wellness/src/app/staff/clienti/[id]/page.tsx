import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dateNum, euro, stamp, time, todayISO } from "@/lib/format";
import { loadTrainers, WEEKDAYS } from "@/lib/staff";
import { KIND_LABEL, type Certificate, type Charge, type Member } from "@/lib/types";
import { Flash, type FlashParams } from "@/components/Flash";
import { MemberForm } from "@/components/MemberForm";
import { CertPill } from "@/components/CertPill";
import { AccessBox } from "@/components/AccessBox";
import { MonthHistory } from "@/components/MonthHistory";
import {
  addCharge, addFixed, archiveMember, deleteCharge, deleteMember, markPaid, removeFixed, reviewCert, unarchiveMember,
} from "../../actions";

export const metadata: Metadata = { title: "Cliente" };

type Slot = { id: string; weekday: number; start_time: string; kind: "small" | "personal"; capacity: number; trainer_id: string | null; active: boolean };

export default async function MemberPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: FlashParams }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  await requireStaff();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.from("members").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const m = data as Member;

  const [{ data: fixed }, { data: slots }, { data: sm }, { data: charges }, { data: certs }, tr, { data: recent }, { data: attended }] = await Promise.all([
    supabase.from("slot_members").select("slot_id").eq("member_id", id),
    supabase.from("slots").select("*").eq("active", true).order("weekday").order("start_time"),
    supabase.from("slot_members").select("slot_id"),
    supabase.from("charges").select("*").eq("member_id", id).order("due_on", { ascending: false }),
    supabase.from("certificates").select("*").eq("member_id", id).order("uploaded_at", { ascending: false }),
    loadTrainers(supabase),
    supabase.from("sessions").select("id, date, start_time, kind, session_members!inner(member_id)")
      .eq("session_members.member_id", id).eq("cancelled", false).lte("date", todayISO())
      .order("date", { ascending: false }).order("start_time", { ascending: false }).limit(8),
    supabase.from("sessions").select("date, session_members!inner(member_id)")
      .eq("session_members.member_id", id).eq("cancelled", false).lte("date", todayISO()).limit(5000),
  ]);
  const mine = new Set((fixed ?? []).map((r) => r.slot_id));
  const used = new Map<string, number>();
  for (const r of sm ?? []) used.set(r.slot_id, (used.get(r.slot_id) ?? 0) + 1);
  const allSlots = (slots as Slot[] | null) ?? [];
  const mySlots = allSlots.filter((s) => mine.has(s.id));
  const freeSlots = allSlots.filter((s) => !mine.has(s.id) && (used.get(s.id) ?? 0) < s.capacity);
  const chargeList = (charges as Charge[] | null) ?? [];
  const certList = (certs as Certificate[] | null) ?? [];
  const lastCert = certList[0] ?? null;
  const certUrl = lastCert ? (await supabase.storage.from("certificates").createSignedUrl(lastCert.file_path, 600)).data?.signedUrl : null;
  const past = (recent ?? []) as { id: string; date: string; start_time: string; kind: "small" | "personal" }[];
  const slotLabel = (s: Slot) => `${WEEKDAYS[s.weekday]} ${time(s.start_time)} · ${KIND_LABEL[s.kind]} · ${tr.byId.get(s.trainer_id ?? "")?.name ?? "—"}`;

  return (
    <>
      <Flash sp={sp} />
      <p><Link href="/staff/clienti" className="small">← Clienti</Link></p>
      <div className="row between">
        <h1>{m.full_name}</h1>
        <span className="row">
          {m.archived_at && <span className="pill warn">Archiviato</span>}
          {m.profile_id ? <span className="pill ok">App attiva</span> : <span className="pill">App non attiva</span>}
        </span>
      </div>

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", alignItems: "start" }}>
        <section>
          <div className="card"><h2>Percorso e dati</h2><MemberForm m={m} trainers={tr.list} /></div>

          {!m.archived_at && <AccessBox memberId={id} hasAccount={!!m.profile_id} hasEmail={!!m.email} />}

          <div className="card">
            <h2>Appuntamenti fissi</h2>
            {mySlots.length === 0 ? <p className="mute">Nessun appuntamento fisso.</p> : (
              <ul className="list">
                {mySlots.map((s) => (
                  <li key={s.id} className="row between">
                    <span className="row"><span className="dot" style={{ background: tr.byId.get(s.trainer_id ?? "")?.color }} />{slotLabel(s)}</span>
                    <form action={removeFixed}>
                      <input type="hidden" name="member_id" value={id} /><input type="hidden" name="slot_id" value={s.id} />
                      <button className="link">Togli</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            {!m.archived_at && freeSlots.length > 0 && (
              <form action={addFixed} className="row" style={{ marginTop: 10 }}>
                <input type="hidden" name="member_id" value={id} />
                <select name="slot_id" style={{ flex: 1, minWidth: 200 }} aria-label="Orario">
                  {freeSlots.map((s) => <option key={s.id} value={s.id}>{slotLabel(s)} ({used.get(s.id) ?? 0}/{s.capacity})</option>)}
                </select>
                <button>Aggiungi</button>
              </form>
            )}
          </div>

          <div className="card">
            <h2>Ultime lezioni</h2>
            {past.length === 0 ? <p className="mute">Nessuna lezione fatta.</p> : (
              <ul className="list">{past.map((s) => (
                <li key={s.id}><Link href={`/staff/lezione/${s.id}`}>{dateNum(s.date)} · {time(s.start_time)}</Link> <span className="mute small">{KIND_LABEL[s.kind]}</span></li>
              ))}</ul>
            )}
          </div>
        </section>

        <section>
          <MonthHistory
            lessonDates={(attended ?? []).map((r) => r.date as string)}
            charges={chargeList}
            since={(data as { created_at?: string }).created_at?.slice(0, 10) ?? todayISO()}
            today={todayISO()}
          />
          <div className="card">
            <h2>Pagamenti</h2>
            {chargeList.length === 0 ? <p className="mute">Nessun pagamento.</p> : (
              <ul className="list">
                {chargeList.map((c) => (
                  <li key={c.id} className="row between">
                    <span>{c.description} · <b>{euro(c.amount_cents)}</b><br />
                      <span className="mute small">{c.paid_at ? `Ricevuta ${c.receipt_number} · ${stamp(c.paid_at)}` : `Scadenza ${dateNum(c.due_on)}`}</span>
                    </span>
                    {c.paid_at ? <span className="pill ok">Pagato</span> : (
                      <span className="row">
                        <form action={markPaid}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="back" value={`/staff/clienti/${id}`} /><button className="primary">Segna pagato</button></form>
                        <form action={deleteCharge}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="back" value={`/staff/clienti/${id}`} /><button className="link">Togli</button></form>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <form action={addCharge} style={{ marginTop: 12 }}>
              <input type="hidden" name="member_id" value={id} />
              <div className="grid" style={{ gridTemplateColumns: "2fr 1fr 1fr", gap: 8 }}>
                <input name="description" placeholder="Es. Mensile gennaio" required aria-label="Descrizione" />
                <input name="amount" inputMode="decimal" placeholder="€" required aria-label="Importo in euro" />
                <input name="due_on" type="date" aria-label="Scadenza" />
              </div>
              <button style={{ marginTop: 8 }}>+ Aggiungi da pagare</button>
            </form>
          </div>

          <div className="card">
            <div className="row between"><h2>Certificato medico</h2><CertPill c={lastCert} /></div>
            {lastCert ? (
              <>
                <p className="small">Caricato il {stamp(lastCert.uploaded_at)} {certUrl && <>· <a href={certUrl} target="_blank" rel="noreferrer">Apri file</a></>}</p>
                {lastCert.status === "pending" && (
                  <form action={reviewCert} className="row">
                    <input type="hidden" name="id" value={lastCert.id} /><input type="hidden" name="back" value={`/staff/clienti/${id}`} />
                    <input type="date" name="expires_on" defaultValue={lastCert.expires_on ?? ""} style={{ width: 160 }} aria-label="Scadenza" />
                    <button className="primary" name="status" value="approved">Approva</button>
                    <button className="danger" name="status" value="rejected">Rifiuta</button>
                  </form>
                )}
              </>
            ) : <p className="mute small">Il cliente lo carica dalla sua app (Account).</p>}
          </div>

          <div className="card">
            <h2>Archivio</h2>
            {m.archived_at ? (
              <>
                <p className="small">Archiviato il {stamp(m.archived_at)}. Non compare nelle liste e nel calendario.</p>
                <form action={unarchiveMember}><input type="hidden" name="id" value={id} /><button>Riattiva cliente</button></form>
                <details style={{ marginTop: 14 }}>
                  <summary className="small" style={{ cursor: "pointer", color: "var(--badt)" }}>Elimina definitivamente</summary>
                  <form action={deleteMember} style={{ marginTop: 8 }}>
                    <input type="hidden" name="id" value={id} />
                    <p className="small">Cancella per sempre dati, schede, pagamenti, certificati e account. Non si può annullare.</p>
                    <label>Scrivi ELIMINA per confermare<input name="confirm" autoComplete="off" required /></label>
                    <button className="danger">Elimina per sempre</button>
                  </form>
                </details>
              </>
            ) : (
              <>
                <p className="small mute">Archiviare toglie il cliente da liste e lezioni future ma tiene lo storico.</p>
                <form action={archiveMember}><input type="hidden" name="id" value={id} /><button>Archivia cliente</button></form>
              </>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
