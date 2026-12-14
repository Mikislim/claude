import type { Metadata } from "next";
import { requireClient } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dayLong, time, todayISO } from "@/lib/format";
import { KIND_LABEL, type Session, type Trainer, type WorkoutCard } from "@/lib/types";
import { CardView } from "@/components/CardView";

export const metadata: Metadata = { title: "Allenamenti" };

export default async function Workouts() {
  await requireClient();
  const supabase = await createClient();
  const [{ data: past }, { data: cards }, { data: trainers }] = await Promise.all([
    supabase.from("sessions").select("*").lte("date", todayISO()).eq("cancelled", false)
      .order("date", { ascending: false }).order("start_time", { ascending: false }).limit(40),
    supabase.from("workout_cards").select("*"),
    supabase.from("trainers").select("id, name, color"),
  ]);
  const byS = new Map((cards as WorkoutCard[] | null ?? []).map((c) => [c.session_id, c]));
  const tr = new Map((trainers as Trainer[] | null ?? []).map((t) => [t.id, t]));
  const list = (past as Session[] | null) ?? [];

  return (
    <>
      <h1>I tuoi allenamenti</h1>
      <p className="mute">Le lezioni fatte e, quando il trainer la inserisce, la scheda di ogni lezione.</p>
      {list.length === 0 && <p className="empty">Ancora nessun allenamento.</p>}
      {list.map((s) => {
        const c = byS.get(s.id);
        const t = tr.get(s.trainer_id ?? "");
        return (
          <details key={s.id} className="card" open={list[0] === s && !!c}>
            <summary className="row between" style={{ cursor: "pointer", listStyle: "none" }}>
              <span className="row">
                <span className="dot" style={{ background: t?.color }} />
                <span>
                  <b style={{ textTransform: "capitalize" }}>{dayLong(s.date)}</b> · {time(s.start_time)}
                  <br /><span className="mute small">{KIND_LABEL[s.kind]} · {t?.name}</span>
                </span>
              </span>
              {c ? <span className="pill ok">Scheda</span> : <span className="pill">Senza scheda</span>}
            </summary>
            <div style={{ marginTop: 12 }}>
              {c ? <CardView exercises={c.exercises} note={c.note} /> : <p className="mute small">Il trainer non ha inserito la scheda per questa lezione.</p>}
            </div>
          </details>
        );
      })}
    </>
  );
}
