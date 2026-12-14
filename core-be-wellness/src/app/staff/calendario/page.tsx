import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { addDays, dayShort, isISODate, mondayOf, time, todayISO } from "@/lib/format";
import { ensureSessions, loadTrainers } from "@/lib/staff";
import { KIND_LABEL, type Session } from "@/lib/types";
import { Flash, type FlashParams } from "@/components/Flash";
import { createSession } from "../actions";

export const metadata: Metadata = { title: "Calendario" };

export default async function Calendar({ searchParams }: { searchParams: FlashParams }) {
  const sp = await searchParams;
  await requireStaff();
  const supabase = await createClient();
  const today = todayISO();
  const mon = mondayOf(isISODate(sp.w) ? sp.w : today);
  const sat = addDays(mon, 5);
  await ensureSessions(supabase, mon, addDays(mon, 6));

  const [{ data: sess }, { data: sm }, tr] = await Promise.all([
    supabase.from("sessions").select("*").gte("date", mon).lte("date", addDays(mon, 6)).order("start_time"),
    supabase.from("session_members").select("session_id, sessions!inner(date)").gte("sessions.date", mon).lte("sessions.date", addDays(mon, 6)),
    loadTrainers(supabase),
  ]);
  const sessions = (sess as Session[] | null) ?? [];
  const count = new Map<string, number>();
  for (const r of sm ?? []) count.set(r.session_id, (count.get(r.session_id) ?? 0) + 1);
  const filter = sp.t && tr.byId.has(sp.t) ? sp.t : null;
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i))
    .filter((d, i) => i < 6 || sessions.some((s) => s.date === d));

  const q = (extra: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const all = { w: mon, t: filter, ...extra };
    for (const [k, v] of Object.entries(all)) if (v) p.set(k, v);
    return `/staff/calendario?${p}`;
  };

  return (
    <>
      <Flash sp={sp} />
      <div className="row between">
        <h1>Calendario</h1>
        <div className="row">
          <Link className="btn" href={q({ w: addDays(mon, -7) })} aria-label="Settimana precedente">←</Link>
          <Link className="btn" href={q({ w: today })}>Questa settimana</Link>
          <Link className="btn" href={q({ w: addDays(mon, 7) })} aria-label="Settimana successiva">→</Link>
        </div>
      </div>
      <p className="mute">{dayShort(mon)} – {dayShort(sat)}</p>

      <div className="legend" style={{ margin: "10px 0 16px" }}>
        <Link href={q({ t: null })} className={`pill ${!filter ? "y" : ""}`}>Tutti</Link>
        {tr.list.filter((t) => t.active).map((t) => (
          <Link key={t.id} href={q({ t: t.id })} className={`pill ${filter === t.id ? "y" : ""}`}>
            <span className="dot" style={{ background: t.color }} />{t.name}
          </Link>
        ))}
      </div>

      <div className="week">
        {days.map((d) => (
          <div key={d} className={`day ${d === today ? "today" : ""}`}>
            <h3>{dayShort(d)}</h3>
            {sessions.filter((s) => s.date === d && (!filter || s.trainer_id === filter)).map((s) => {
              const t = tr.byId.get(s.trainer_id ?? "");
              const n = count.get(s.id) ?? 0;
              return (
                <Link key={s.id} href={`/staff/lezione/${s.id}`} className={`ev ${s.cancelled ? "off" : ""}`} style={{ "--c": t?.color } as React.CSSProperties}>
                  <b>{time(s.start_time)}</b>
                  <span className="small">{KIND_LABEL[s.kind]}</span>
                  <span className="small mute" style={{ display: "block" }}>{t?.name ?? "—"} · {n}/{s.capacity}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </div>

      <details className="card" style={{ marginTop: 16 }}>
        <summary style={{ cursor: "pointer", fontWeight: 700 }}>+ Lezione extra (una sola volta)</summary>
        <form action={createSession} className="grid" style={{ marginTop: 12, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
          <input type="hidden" name="back" value={q({})} />
          <label>Data<input type="date" name="date" defaultValue={today} required /></label>
          <label>Ora<input type="time" name="start_time" required /></label>
          <label>Tipo
            <select name="kind"><option value="small">Small group</option><option value="personal">Personal 1:1</option></select>
          </label>
          <label>Trainer
            <select name="trainer_id">{tr.list.filter((t) => t.active).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          </label>
          <div style={{ alignSelf: "end", marginBottom: 10 }}><button className="primary">Crea</button></div>
        </form>
      </details>
    </>
  );
}
