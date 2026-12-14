"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/browser";

// I link delle email standard di Supabase (invito, recupero password) portano
// l'accesso nella parte dopo "#" dell'indirizzo, che il server non vede.
// Qui lo leggiamo nel browser, apriamo la sessione e mandiamo a scegliere la password.
export function HashSession() {
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (!hash) return;
    const p = new URLSearchParams(hash);
    const clean = () => history.replaceState(null, "", window.location.pathname + window.location.search);

    if (p.get("error") || p.get("error_code")) {
      clean();
      const expired = p.get("error_code") === "otp_expired";
      queueMicrotask(() => setMsg(expired
        ? "Il link è scaduto o è già stato usato. Chiedi alla palestra un nuovo invito, oppure usa “Password dimenticata?”."
        : "Il link non è valido. Chiedine uno nuovo alla palestra."));
      return;
    }

    const access_token = p.get("access_token");
    const refresh_token = p.get("refresh_token");
    if (!access_token || !refresh_token) return;
    const type = p.get("type");
    clean();

    createClient().auth.setSession({ access_token, refresh_token }).then(({ error }) => {
      if (error) return setMsg("Il link non è valido. Chiedine uno nuovo alla palestra.");
      // Caricamento completo: così il server vede subito la nuova sessione
      window.location.replace(type === "invite" || type === "recovery" || type === "signup" ? "/imposta-password" : "/");
    });
  }, []);

  if (!msg) return null;
  return (
    <div className="msg bad hashmsg" role="alert">
      {msg}
      <button className="link" onClick={() => setMsg(null)} aria-label="Chiudi">✕</button>
    </div>
  );
}
