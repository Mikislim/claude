import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dateNum, euro, stamp, todayISO } from "@/lib/format";
import type { Charge } from "@/lib/types";
import { Flash, type FlashParams } from "@/components/Flash";
import { markPaid } from "../actions";

export const metadata: Metadata = { title: "Pagamenti" };

type Row = Charge & { members: { id: string; full_name: string } | null };

export default async function StaffPayments({ searchParams }: { searchParams: FlashParams }) {
  const sp = await searchParams;
  await requireStaff();
  const supabase = await createClient();
  const month = todayISO().slice(0, 7) + "-01";
  const [{ data: open }, { data: paid }] = await Promise.all([
    supabase.from("charges").select("*, members(id, full_name)").is("paid_at", null).order("due_on"),
    supabase.from("charges").select("*, members(id, full_name)").not("paid_at", "is", null).order("paid_at", { ascending: false }).limit(30),
  ]);
  const o = (open as Row[] | null) ?? [];
  const p = (paid as Row[] | null) ?? [];
  const today = todayISO();
  const due = o.reduce((s, c) => s + c.amount_cents, 0);
  const late = o.filter((c) => c.due_on < today);
  const thisMonth = p.filter((c) => c.paid_at! >= month).reduce((s, c) => s + c.amount_cents, 0);

  return (
    <>
      <Flash sp={sp} />
      <h1>Pagamenti</h1>
      <div className="grid">
        <div className="card hero"><p className="mute small">Da incassare</p><p className="big">{euro(due)}</p></div>
        <div className="card"><p className="mute small">Scaduti</p><p className="big">{late.length}</p></div>
        <div className="card"><p className="mute small">Incassato questo mese</p><p className="big">{euro(thisMonth)}</p></div>
      </div>

      <section className="card tablewrap">
        <h2>Da saldare</h2>
        {o.length === 0 ? <p className="empty">Tutti in regola.</p> : (
          <table>
            <thead><tr><th>Cliente</th><th>Descrizione</th><th>Scadenza</th><th>Importo</th><th></th></tr></thead>
            <tbody>
              {o.map((c) => (
                <tr key={c.id}>
                  <td><Link href={`/staff/clienti/${c.members?.id}`}>{c.members?.full_name}</Link></td>
                  <td>{c.description}</td>
                  <td>{c.due_on < today ? <span className="pill bad">{dateNum(c.due_on)}</span> : dateNum(c.due_on)}</td>
                  <td><b>{euro(c.amount_cents)}</b></td>
                  <td><form action={markPaid}><input type="hidden" name="id" value={c.id} /><button className="primary">Segna pagato</button></form></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card tablewrap">
        <h2>Ultime ricevute</h2>
        {p.length === 0 ? <p className="empty">Ancora nessuna.</p> : (
          <table>
            <thead><tr><th>N.</th><th>Cliente</th><th>Descrizione</th><th>Data</th><th>Importo</th></tr></thead>
            <tbody>
              {p.map((c) => (
                <tr key={c.id}>
                  <td>{c.receipt_number}</td>
                  <td>{c.members?.full_name}</td>
                  <td>{c.description}</td>
                  <td>{stamp(c.paid_at!)}</td>
                  <td>{euro(c.amount_cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mute small">Sono ricevute interne: la fattura elettronica si emette con il software di fatturazione della palestra.</p>
      </section>
    </>
  );
}
