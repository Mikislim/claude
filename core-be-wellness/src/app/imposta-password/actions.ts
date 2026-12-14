"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type PwState = { error?: string; ok?: boolean };

export async function setPassword(_: PwState, form: FormData): Promise<PwState> {
  const p1 = String(form.get("password") ?? "");
  const p2 = String(form.get("confirm") ?? "");
  if (p1.length < 8) return { error: "La password deve avere almeno 8 caratteri." };
  if (p1 !== p2) return { error: "Le due password non coincidono." };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: p1, data: { must_change_password: false } });
  if (error) return { error: "Non sono riuscito a salvare la password. Riprova." };
  if (form.get("stay") === "1") return { ok: true };
  redirect("/");
}
