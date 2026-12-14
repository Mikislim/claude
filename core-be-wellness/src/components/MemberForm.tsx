import type { Member, Trainer } from "@/lib/types";
import { saveMember } from "@/app/staff/actions";

const PLANS = ["Mensile", "Trimestrale", "Annuale", "Pacchetto 10 personal"];

export function MemberForm({ m, trainers }: { m?: Member; trainers: Trainer[] }) {
  return (
    <form action={saveMember}>
      {m && <input type="hidden" name="id" value={m.id} />}
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0 14px" }}>
        <label>Nome e cognome<input name="full_name" defaultValue={m?.full_name} required maxLength={120} /></label>
        <label>Email<input name="email" type="email" defaultValue={m?.email ?? ""} maxLength={200} /></label>
        <label>Telefono<input name="phone" type="tel" defaultValue={m?.phone ?? ""} maxLength={40} /></label>
        <label>Trainer di riferimento
          <select name="coach_id" defaultValue={m?.coach_id ?? ""}>
            <option value="">—</option>
            {trainers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label>Abbonamento
          <input name="plan" list="plans" defaultValue={m?.plan ?? ""} maxLength={80} />
          <datalist id="plans">{PLANS.map((p) => <option key={p} value={p} />)}</datalist>
        </label>
        <label>Scadenza abbonamento<input name="plan_expires_on" type="date" defaultValue={m?.plan_expires_on ?? ""} /></label>
      </div>
      <label>Obiettivo del percorso<textarea name="goal" defaultValue={m?.goal ?? ""} maxLength={1000} /></label>
      <label>Limiti, infortuni, attenzioni<textarea name="limits" defaultValue={m?.limits ?? ""} maxLength={1000} /></label>
      <button className="primary">{m ? "Salva dati" : "Crea cliente"}</button>
    </form>
  );
}
