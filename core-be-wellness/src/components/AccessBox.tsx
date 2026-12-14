"use client";
import { useState, useTransition } from "react";
import { createAccess, inviteMember, type AccessResult } from "@/app/staff/actions";

export function AccessBox({ memberId, hasAccount, hasEmail }: { memberId: string; hasAccount: boolean; hasEmail: boolean }) {
  const [res, setRes] = useState<AccessResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const site = typeof window !== "undefined" ? window.location.origin : "";

  function run() {
    if (hasAccount && !confirm("Generare una nuova password temporanea? Quella attuale del cliente smetterà di funzionare.")) return;
    setCopied(false);
    start(async () => setRes(await createAccess(memberId)));
  }

  const text = res?.password
    ? `Ciao! Ecco il tuo accesso all'app Core Be Wellness:\n${site}\nEmail: ${res.email}\nPassword temporanea: ${res.password}\nAl primo accesso ti chiederà di sceglierne una tua.`
    : "";

  return (
    <div className="card">
      <div className="row between">
        <h2>Accesso all&apos;app</h2>
        {hasAccount ? <span className="pill ok">Account attivo</span> : <span className="pill">Nessun account</span>}
      </div>

      {res?.error && <p className="msg bad" role="alert">{res.error}</p>}

      {res?.password ? (
        <div className="stack">
          <p className="small">Dai questi dati al cliente. <b>La password si vede solo ora</b>: al primo accesso il cliente ne sceglie una sua.</p>
          <p className="pwbox">
            <span className="mute small">Email</span> <b>{res.email}</b><br />
            <span className="mute small">Password temporanea</span> <b className="pw">{res.password}</b>
          </p>
          <div className="row">
            <button className="primary" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}>
              {copied ? "Copiato ✓" : "Copia messaggio per il cliente"}
            </button>
            <button className="link" onClick={() => setRes(null)}>Chiudi</button>
          </div>
        </div>
      ) : (
        <>
          <p className="small mute">
            {hasAccount
              ? "Se il cliente ha dimenticato la password, generane una nuova temporanea."
              : "Crea tu l'accesso: l'app genera una password temporanea da dare al cliente. Niente email da aspettare."}
          </p>
          <div className="row">
            <button className="primary" onClick={run} disabled={pending || !hasEmail}>
              {pending ? "Attendi…" : hasAccount ? "Nuova password temporanea" : "Crea accesso"}
            </button>
            {!hasAccount && hasEmail && (
              <form action={inviteMember}>
                <input type="hidden" name="id" value={memberId} />
                <button className="link">oppure invia invito via email</button>
              </form>
            )}
          </div>
          {!hasEmail && <p className="small mute">Serve l&apos;email del cliente nei dati qui sopra: sarà il suo nome utente.</p>}
        </>
      )}
    </div>
  );
}
