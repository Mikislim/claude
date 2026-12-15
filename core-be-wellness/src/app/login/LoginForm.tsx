"use client";
import { useActionState, useState } from "react";
import { PasswordInput } from "@/components/PasswordInput";
import { forgotPassword, login, type LoginState } from "./actions";

export function LoginForm({ notice }: { notice?: string }) {
  const [mode, setMode] = useState<"login" | "forgot">("login");
  const [state, action, pending] = useActionState<LoginState, FormData>(mode === "login" ? login : forgotPassword, {});

  return (
    <form action={action} className="card" key={mode}>
      <h1>{mode === "login" ? "Accedi" : "Password dimenticata"}</h1>
      {notice && <p className="msg bad">{notice}</p>}
      {state.error && <p className="msg bad" role="alert">{state.error}</p>}
      {state.sent && <p className="msg ok">Se l&apos;email è registrata, riceverai un link per scegliere una nuova password.</p>}
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
      {mode === "login" && (
        <label>
          Password
          <PasswordInput name="password" autoComplete="current-password" required />
        </label>
      )}
      <div className="row between">
        <button className="primary" disabled={pending}>
          {pending ? "Attendi…" : mode === "login" ? "Entra" : "Invia link"}
        </button>
        <button type="button" className="link" onClick={() => setMode(mode === "login" ? "forgot" : "login")}>
          {mode === "login" ? "Password dimenticata?" : "Torna al login"}
        </button>
      </div>
      <p className="mute small" style={{ marginTop: 14 }}>
        L&apos;accesso è su invito: il tuo account lo crea la palestra.
      </p>
    </form>
  );
}
