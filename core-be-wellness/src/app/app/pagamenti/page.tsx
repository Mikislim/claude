import type { Metadata } from "next";
import { requireClient } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dateNum, euro } from "@/lib/format";
import type { Charge } from "@/lib/types";

export const metadata: Metadata = { title: "Pagamenti" };

export default async function Payments() {
  await requireClient();
  const supabase = await createClient();
  const { data } = await supabase.from("charges").select("*").order("due_on", { ascending: false });
  const all = (data as Charge[] | null) ?? [];
  const open = all.filter((c) => !c.paid_at);
  const paid = all.filter((c) => c.paid_at);
  const due = open.reduce((s, c) => s + c.amount_cents, 0);

  return (
    <>
      <h1>Pagamenti</h1>
      <section className="card hero">
        <p className="mute small">Da saldare</p>
        <p className="big">{euro(due)}</p>
        <p className="mute small">Si paga in palestra. Appena il pagamento è registrato ricevi la ricevuta qui.</p>
      </section>

      <section className="card">
        <h2>Da saldare</h2>
        {open.length === 0 ? <p className="empty">Sei in regola, nulla da saldare.</p> : (
          <ul className="list">
            {open.map((c) => (
              <li key={c.id} className="row between">
                <span>{c.description}<br /><span className="mute small">Scadenza {dateNum(c.due_on)}</span></span>
                <span className="pill bad">{euro(c.amount_cents)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>Pagati</h2>
        {paid.length === 0 ? <p className="empty">Nessun pagamento registrato.</p> : (
          <ul className="list">
            {paid.map((c) => (
              <li key={c.id} className="row between">
                <span>{c.description}<br /><span className="mute small">Ricevuta n. {c.receipt_number} · {dateNum(c.paid_at!.slice(0, 10))}</span></span>
                <span className="pill ok">{euro(c.amount_cents)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
