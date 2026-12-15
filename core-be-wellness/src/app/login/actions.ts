"use server";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { error?: string; sent?: boolean; ok?: boolean; name?: string };

export async function login(_: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Inserisci email e password." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Email o password non corretti." };
  // Il client mostra il benvenuto e poi apre l'area giusta.
  const { data: { user } } = await supabase.auth.getUser();
  const [{ data: profile }, { data: member }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user?.id ?? "").maybeSingle(),
    supabase.from("members").select("full_name").eq("profile_id", user?.id ?? "").maybeSingle(),
  ]);
  const full = (member?.full_name || profile?.full_name || "").trim();
  const name = full.split(/\s+/)[0] ?? "";
  return { ok: true, name };
}

export async function forgotPassword(_: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim();
  if (!email) return { error: "Scrivi la tua email." };
  const supabase = await createClient();
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${site}/auth/confirm?next=/imposta-password` });
  // Stessa risposta anche se l'email non esiste, per non rivelare chi è iscritto.
  return { sent: true };
}
