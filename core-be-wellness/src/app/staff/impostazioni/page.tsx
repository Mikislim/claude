import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { time } from "@/lib/format";
import { loadTrainers, WEEKDAYS } from "@/lib/staff";
import { KIND_LABEL } from "@/lib/types";
import { Flash, type FlashParams } from "@/components/Flash";
import { StaffAccess } from "@/components/StaffAccess";
import { deleteSlot, deleteTrainer, saveSlot, saveTrainer, setSlotTrainer, toggleSlot } from "../actions";
import { ConfirmButton } from "@/components/ConfirmButton";

export const metadata: Metadata = { title: "Orario e trainer" };

type Slot = { id: string; weekday: number; start_time: string; kind: "small" | "personal"; capacity: number; trainer_id: string | null; active: boolean };

export default async function Settings({ searchParams }: { searchParams: FlashParams }) {
  const sp = await searchParams;
  const me = await requireStaff();
  const supabase = await createClient();
  const [{ data: slots }, tr, { data: sm }] = await Promise.all([
    supabase.from("slots").select("*").order("weekday").order("start_time"),
    loadTrainers(supabase),
    supabase.from("slot_members").select("slot_id"),
  ]);
  const used = new Map<string, number>();
  for (const r of sm ?? []) used.set(r.slot_id, (used.get(r.slot_id) ?? 0) + 1);
  const isAdmin = me.role === "admin";
  const linked = tr.list.map((t) => t.profile_id).filter((v): v is string => !!v);
  const { data: accounts } = isAdmin && linked.length
    ? await supabase.from("profiles").select("id, email, role").in("id", linked)
    : { data: [] as { id: string; email: string; role: string }[] };
  const accountById = new Map((accounts ?? []).filter((a) => a.role !== "client").map((a) => [a.id, a]));

  return (
    <>
      <Flash sp={sp} />
      <h1>Orario e trainer</h1>
      <p className="mute">L&apos;orario fisso genera ogni settimana le lezioni nel calendario. Le modifiche valgono per le settimane non ancora aperte; per una singola data modifica la lezione dal calendario.</p>

      <section className="card tablewrap">
        <h2>Orario settimanale</h2>
        <table>
          <thead><tr><th>Giorno</th><th>Ora</th><th>Tipo</th><th>Trainer</th><th>Clienti fissi</th><th></th></tr></thead>
          <tbody>
            {((slots as Slot[] | null) ?? []).map((s) => (
              <tr key={s.id} style={{ opacity: s.active ? 1 : 0.5 }}>
                <td>{WEEKDAYS[s.weekday]}</td>
                <td>{time(s.start_time)}</td>
                <td>{KIND_LABEL[s.kind]}</td>
                <td>
                  <form action={setSlotTrainer} className="row" style={{ flexWrap: "nowrap" }}>
                    <input type="hidden" name="id" value={s.id} />
                    <select name="trainer_id" defaultValue={s.trainer_id ?? ""} style={{ minWidth: 120 }} aria-label="Trainer">
                      {tr.list.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                    <button>OK</button>
                  </form>
                </td>
                <td>{used.get(s.id) ?? 0}/{s.capacity}</td>
                <td>
                  <form action={toggleSlot}>
                    <input type="hidden" name="id" value={s.id} /><input type="hidden" name="active" value={s.active ? "0" : "1"} />
                    <button className="link">{s.active ? "Sospendi" : "Riattiva"}</button>
                  </form>
                  <form action={deleteSlot}>
                    <input type="hidden" name="id" value={s.id} />
                    <ConfirmButton message={`Eliminare l'orario di ${WEEKDAYS[s.weekday]} alle ${time(s.start_time)}?${(used.get(s.id) ?? 0) ? ` I suoi ${used.get(s.id)} clienti fissi perdono questo appuntamento.` : ""} Le lezioni future senza scheda spariscono, quelle già fatte restano.`}>Elimina</ConfirmButton>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <form action={saveSlot} className="grid" style={{ marginTop: 14, gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))" }}>
          <label>Giorno
            <select name="weekday">{WEEKDAYS.slice(1).map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select>
          </label>
          <label>Ora<input type="time" name="start_time" required /></label>
          <label>Tipo<select name="kind"><option value="small">Small group (max 6)</option><option value="personal">Personal 1:1</option></select></label>
          <label>Trainer<select name="trainer_id">{tr.list.filter((t) => t.active).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
          <div style={{ alignSelf: "end", marginBottom: 10 }}><button className="primary">+ Aggiungi orario</button></div>
        </form>
      </section>

      <section className="card">
        <h2>Trainer</h2>
        {!isAdmin && <p className="mute small">Solo l&apos;amministratore può modificare i trainer.</p>}
        {isAdmin && <p className="mute small">Con &quot;Dai accesso&quot; il trainer entra nel gestionale con la sua email. Spunta &quot;Anche amministratore&quot; per dargli gli stessi poteri tuoi.</p>}
        <ul className="list">
          {tr.list.map((t) => (
            <li key={t.id}>
              <form action={saveTrainer} className="row">
                <input type="hidden" name="id" value={t.id} />
                <input type="color" name="color" defaultValue={t.color} style={{ width: 48, padding: 2 }} aria-label="Colore" disabled={!isAdmin} />
                <input name="name" defaultValue={t.name} style={{ flex: 1, minWidth: 140 }} aria-label="Nome" disabled={!isAdmin} />
                <label className="check" style={{ margin: 0 }}><input type="checkbox" name="active" defaultChecked={t.active} disabled={!isAdmin} /> Attivo</label>
                {isAdmin && <button>Salva</button>}
              </form>
              {isAdmin && t.profile_id !== me.userId && (
                <form action={deleteTrainer} className="row" style={{ justifyContent: "flex-end" }}>
                  <input type="hidden" name="id" value={t.id} />
                  <ConfirmButton message={`Eliminare ${t.name}?${t.profile_id ? " Perde anche l'accesso al gestionale." : ""} Le sue lezioni e i suoi orari restano, senza trainer.`}>Elimina trainer</ConfirmButton>
                </form>
              )}
              {isAdmin && (
                <StaffAccess
                  trainerId={t.id}
                  trainerName={t.name}
                  account={t.profile_id && accountById.get(t.profile_id) ? { email: accountById.get(t.profile_id)!.email, role: accountById.get(t.profile_id)!.role } : null}
                  isMe={t.profile_id === me.userId}
                />
              )}
            </li>
          ))}
        </ul>
        {isAdmin && (
          <form action={saveTrainer} className="row" style={{ marginTop: 10 }}>
            <input type="color" name="color" defaultValue="#2f6fed" style={{ width: 48, padding: 2 }} aria-label="Colore" />
            <input name="name" placeholder="Nome del nuovo trainer" required style={{ flex: 1, minWidth: 140 }} />
            <button className="primary">+ Aggiungi</button>
          </form>
        )}
      </section>
    </>
  );
}
