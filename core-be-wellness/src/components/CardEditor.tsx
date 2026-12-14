"use client";
import { useState } from "react";
import type { Exercise } from "@/lib/types";
import { saveCard } from "@/app/staff/actions";

export function CardEditor({ sessionId, memberId, initial, note, back }: {
  sessionId: string; memberId: string; initial: Exercise[]; note: string | null; back: string;
}) {
  const [rows, setRows] = useState<Exercise[]>(initial.length ? initial : [{ n: "", sr: "", kg: "" }]);
  return (
    <form action={saveCard} style={{ marginTop: 10 }}>
      <input type="hidden" name="session_id" value={sessionId} />
      <input type="hidden" name="member_id" value={memberId} />
      <input type="hidden" name="back" value={back} />
      <div className="ex exhead"><span>Esercizio</span><span>Serie × rip.</span><span>Carico</span></div>
      {rows.map((r, i) => (
        <div className="ex" key={i}>
          <input name="n" defaultValue={r.n} placeholder="Squat" aria-label={`Esercizio ${i + 1}`} />
          <input name="sr" defaultValue={r.sr} placeholder="4×8" aria-label={`Serie ${i + 1}`} />
          <input name="kg" defaultValue={r.kg} placeholder="40 kg" aria-label={`Carico ${i + 1}`} />
        </div>
      ))}
      <button type="button" className="link" style={{ margin: "8px 0" }} onClick={() => setRows([...rows, { n: "", sr: "", kg: "" }])}>
        + Aggiungi esercizio
      </button>
      <label>Note per il cliente<textarea name="note" defaultValue={note ?? ""} maxLength={1000} /></label>
      <button className="primary">Salva scheda</button>
    </form>
  );
}
