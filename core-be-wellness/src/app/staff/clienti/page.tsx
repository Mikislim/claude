import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { addDays, dateNum, euro, todayISO } from "@/lib/format";
import { INACTIVE_DAYS } from "@/lib/staff";
import type { Member } from "@/lib/types";
import { Flash, type FlashParams } from "@/components/Flash";
import { archiveInactive } from "../actions";

export const metadata: Metadata = { title: "Clienti" };

type Stats = { member_id: string; last_session: string | null; unpaid_count: number; unpaid_cents: number };

export default async function Members({ searchParams }: { searchParams: FlashParams }) {
  const sp = await searchParams;
  await requireStaff();
  const supabase = await createClient();
  const [{ data: ms }, { data: st }] = await Promise.all([
    supabase.from("members").select("*").order("full_name"),
    supabase.from("member_stats").select("*"),
  ]);
  const stats = new Map(((st as Stats[] | null) ?? []).map((s) => [s.member_id, s]));
  const limit = addDays(todayISO(), -INACTIVE_DAYS);
  const all = ((ms as Member[] | null) ?? []).map((m) => {
    const s = stats.get(m.id);
    const ref = s?.last_session ?? m.created_at.slice(0, 10);
    return { ...m, s, inactive: !m.archived_at && ref < limit };
  });

  const f = sp.f === "inattivi" || sp.f === "archiviati" ? sp.f : "attivi";
  const q = (sp.q ?? "").trim().toLowerCase();
  const shown = all
    .filter((m) => (f === "archiviati" ? !!m.archived_at : f === "inattivi" ? m.inactive : !m.archived_at))
    .filter((m) => !q || m.full_name.toLowerCase().includes(q) || (m.email ?? "").includes(q));
  const inactive = all.filter((m) => m.inactive);
  const counts = { attivi: all.filter((m) => !m.archived_at).length, inattivi: inactive.length, archiviati: all.filter((m) => m.archived_at).length };

  return (
    <>
      <Flash sp={sp} />
      <div className="row between">
        <h1>Clienti</h1>
        <Link href="/staff/clienti/nuovo" className="btn primary">+ Nuovo cliente</Link>
      </div>

      <form className="row" style={{ margin: "8px 0 14px" }}>
        <input type="hidden" name="f" value={f} />
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Cerca per nome o email" style={{ flex: 1, minWidth: 180 }} aria-label="Cerca" />
        <button>Cerca</button>
      </form>
      <div className="legend" style={{ marginBottom: 14 }}>
        {(["attivi", "inattivi", "archiviati"] as const).map((k) => (
          <Link key={k} href={`/staff/clienti?f=${k}`} className={`pill ${f === k ? "y" : ""}`} style={{ textTransform: "capitalize" }}>
            {k} · {counts[k]}
          </Link>
        ))}
      </div>

      {f === "inattivi" && inactive.length > 0 && (
        <form action={archiveInactive} className="card row between">
          <input type="hidden" name="back" value="/staff/clienti?f=inattivi" />
          {inactive.map((m) => <input key={m.id} type="hidden" name="ids" value={m.id} />)}
          <span>Nessuna lezione da più di {INACTIVE_DAYS} giorni. Archiviarli li toglie dalle liste senza cancellare i dati.</span>
          <button className="primary">Archivia tutti gli inattivi ({inactive.length})</button>
        </form>
      )}

      {shown.length === 0 ? <p className="empty">Nessun cliente.</p> : (
        <div className="card tablewrap">
          <table>
            <thead><tr><th>Cliente</th><th>Abbonamento</th><th>Ultima lezione</th><th>Da saldare</th><th>App</th></tr></thead>
            <tbody>
              {shown.map((m) => (
                <tr key={m.id}>
                  <td><Link href={`/staff/clienti/${m.id}`}><b>{m.full_name}</b></Link><br /><span className="mute small">{m.email}</span></td>
                  <td>{m.plan ?? "—"}{m.plan_expires_on && <><br /><span className={`small ${m.plan_expires_on < todayISO() ? "pill bad" : "mute"}`}>{dateNum(m.plan_expires_on)}</span></>}</td>
                  <td>{m.s?.last_session ? dateNum(m.s.last_session) : <span className="mute">mai</span>}{m.inactive && <><br /><span className="pill warn">Inattivo</span></>}</td>
                  <td>{m.s && m.s.unpaid_cents > 0 ? <span className="pill bad">{euro(m.s.unpaid_cents)}</span> : <span className="mute">—</span>}</td>
                  <td>{m.profile_id ? <span className="pill ok">Attiva</span> : <span className="pill">No</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
