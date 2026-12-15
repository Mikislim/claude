"use client";
import { useState, useTransition } from "react";
import { createStaffAccess, revokeStaffAccess, type AccessResult } from "@/app/staff/actions";

type Props = {
  trainerId: string;
  trainerName: string;
  account: { email: string; role: string } | null;
  isMe: boolean;
};

/** Accesso al gestionale di un trainer: lo crea, rigenera la password o lo toglie. Solo admin. */
export function StaffAccess({ trainerId, trainerName, account, isMe }: Props) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState(account?.email ?? "");
  const [asAdmin, setAsAdmin] = useState(account?.role === "admin");
  const [res, setRes] = useState<AccessResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const site = typeof window !== "undefined" ? window.location.origin : "";

  function save() {
    if (account && !isMe && !confirm(`Generare una nuova password temporanea per ${trainerName}? Quella attuale smetterà di funzionare.`)) return;
    setCopied(false);
    start(async () => {
      const r = await createStaffAccess(trainerId, email, asAdmin);
      setRes(r);
      if (!r.error) setOpen(false);
    });
  }

  function revoke() {
    if (!confirm(`Togliere l'accesso al gestionale a ${trainerName}? Il trainer, le sue lezioni e lo storico restano.`)) return;
    start(async () => setRes(await revokeStaffAccess(trainerId)));
  }

  const text = res?.password
    ? `Ciao ${trainerName}! Ecco il tuo accesso al gestionale Core Be Wellness:\n${site}\nEmail: ${res.email}\nPassword temporanea: ${res.password}\nAl primo accesso ti chiederà di sceglierne una tua.`
    : "";

  return (
    <div className="staffaccess">
      <div className="row">
        {account ? (
          <span className="small">
            <span className={account.role === "admin" ? "pill ok" : "pill"}>{account.role === "admin" ? "Admin" : "Trainer"}</span>{" "}
            <span className="mute">{account.email}</span>
          </span>
        ) : (
          <span className="small mute">Nessun accesso al gestionale</span>
        )}
        {!open && !res?.password && (
          <>
            <button type="button" className="link" onClick={() => { setOpen(true); setRes(null); }}>
              {account ? "Modifica accesso" : "Dai accesso"}
            </button>
            {account && !isMe && (
              <button type="button" className="link danger" onClick={revoke} disabled={pending}>Togli accesso</button>
            )}
          </>
        )}
      </div>

      {res?.error && <p className="msg bad" role="alert">{res.error}</p>}

      {open && (
        <div className="stack" style={{ marginTop: 8 }}>
          <label>
            Email del trainer
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@email.it" autoComplete="off" />
          </label>
          <label className="check" style={{ margin: 0 }}>
            <input type="checkbox" checked={asAdmin} onChange={(e) => setAsAdmin(e.target.checked)} disabled={isMe} />{" "}
            Anche amministratore (gestisce trainer, orario e accessi)
          </label>
          <div className="row">
            <button type="button" className="primary" onClick={save} disabled={pending || !email}>
              {pending ? "Attendi…" : account ? "Salva e crea nuova password" : "Crea accesso"}
            </button>
            <button type="button" className="link" onClick={() => setOpen(false)}>Annulla</button>
          </div>
        </div>
      )}

      {res?.password && (
        <div className="stack" style={{ marginTop: 8 }}>
          <p className="small">Dai questi dati a {trainerName}. <b>La password si vede solo ora</b>: al primo accesso ne sceglie una sua.</p>
          <p className="pwbox">
            <span className="mute small">Email</span> <b>{res.email}</b><br />
            <span className="mute small">Password temporanea</span> <b className="pw">{res.password}</b>
          </p>
          <div className="row">
            <button type="button" className="primary" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}>
              {copied ? "Copiato ✓" : "Copia messaggio per il trainer"}
            </button>
            <button type="button" className="link" onClick={() => setRes(null)}>Chiudi</button>
          </div>
        </div>
      )}
    </div>
  );
}
