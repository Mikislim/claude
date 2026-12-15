"use client";
import { useActionState } from "react";
import { PasswordInput } from "@/components/PasswordInput";
import { setPassword, type PwState } from "@/app/imposta-password/actions";

export function PasswordForm({ stay = false, title = "Scegli la password" }: { stay?: boolean; title?: string }) {
  const [state, action, pending] = useActionState<PwState, FormData>(setPassword, {});
  return (
    <form action={action} className="card">
      <h2>{title}</h2>
      {state.error && <p className="msg bad" role="alert">{state.error}</p>}
      {state.ok && <p className="msg ok">Password aggiornata.</p>}
      {stay && <input type="hidden" name="stay" value="1" />}
      <label>
        Nuova password
        <PasswordInput name="password" autoComplete="new-password" minLength={8} required />
      </label>
      <label>
        Ripeti la password
        <PasswordInput name="confirm" autoComplete="new-password" minLength={8} required />
      </label>
      <button className="primary" disabled={pending}>{pending ? "Salvo…" : "Salva password"}</button>
    </form>
  );
}
