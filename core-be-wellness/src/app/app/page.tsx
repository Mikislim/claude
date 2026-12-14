import Link from "next/link";
import { requireClient } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dayLong, euro, stamp, time, todayISO } from "@/lib/format";
import { KIND_LABEL, type Notification, type Session, type Trainer } from "@/lib/types";
import { markAllRead } from "./actions";

export default async function ClientHome() {
  const me = await requireClient();
  const supabase = await createClient();
  const today = todayISO();

  const [{ data: next }, { data: trainers }, { data: notifs }, { data: unpaid }] = await Promise.all([
    supabase.from("sessions").select("*").gte("date", today).order("date").order("start_time").limit(4),
    supabase.from("trainers").select("id, name, color"),
    supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(8),
    supabase.from("charges").select("amount_cents").is("paid_at", null),
  ]);
  const tr = new Map((trainers as Trainer[] | null ?? []).map((t) => [t.id, t]));
  const sessions = (next as Session[] | null) ?? [];
  const notifications = (notifs as Notification[] | null) ?? [];
  const unread = notifications.filter((n) => !n.read_at).length;
  const due = (unpaid ?? []).reduce((s, c) => s + c.amount_cents, 0);

  return (
    <>
      <section className="card hero">
        <p className="mute small">Ciao {me.name.split(" ")[0]}</p>
        {sessions[0] ? (
          <>
            <h1 style={{ textTransform: "capitalize" }}>{dayLong(sessions[0].date)}, {time(sessions[0].start_time)}</h1>
            <p className="mute">
              {KIND_LABEL[sessions[0].kind]} con {tr.get(sessions[0].trainer_id ?? "")?.name ?? "il tuo trainer"}
              {sessions[0].cancelled && " · annullata"}
            </p>
          </>
        ) : (
          <h1>Nessuna lezione in programma</h1>
        )}
      </section>

      {due > 0 && (
        <Link href="/app/pagamenti" className="card row between" style={{ textDecoration: "none" }}>
          <span>Da saldare</span>
          <span className="pill bad">{euro(due)}</span>
        </Link>
      )}

      <section className="card">
        <h2>Prossime lezioni</h2>
        {sessions.length === 0 ? (
          <p className="empty">Le lezioni le fissi con il tuo trainer: appena sono in calendario le vedi qui.</p>
        ) : (
          <ul className="list">
            {sessions.map((s) => {
              const t = tr.get(s.trainer_id ?? "");
              return (
                <li key={s.id} className="row between">
                  <span className="row">
                    <span className="dot" style={{ background: t?.color }} />
                    <span>
                      <b style={{ textTransform: "capitalize" }}>{dayLong(s.date)}</b> · {time(s.start_time)}
                      <br /><span className="mute small">{KIND_LABEL[s.kind]} · {t?.name}</span>
                    </span>
                  </span>
                  {s.cancelled && <span className="pill bad">Annullata</span>}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card">
        <div className="row between">
          <h2>Avvisi {unread > 0 && <span className="pill y">{unread} nuovi</span>}</h2>
          {unread > 0 && (
            <form action={markAllRead}><button className="link">Segna come letti</button></form>
          )}
        </div>
        {notifications.length === 0 ? (
          <p className="empty">Nessun avviso.</p>
        ) : (
          <ul className="list">
            {notifications.map((n) => (
              <li key={n.id}>
                <b>{n.title}</b> {!n.read_at && <span className="pill y">Nuovo</span>}
                <br /><span className="small">{n.body}</span>
                <br /><span className="mute small">{stamp(n.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
