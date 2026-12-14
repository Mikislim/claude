"use client";

export default function StaffError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="card">
      <h2>Qualcosa non ha funzionato</h2>
      <p className="mute">L&apos;operazione non è andata a buon fine. Riprova; se succede ancora, segnalalo.</p>
      <button className="primary" onClick={reset}>Riprova</button>
    </div>
  );
}
