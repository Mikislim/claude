"use server";
import { revalidatePath } from "next/cache";
import { requireClient } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isISODate } from "@/lib/format";

export async function markAllRead() {
  await requireClient();
  const supabase = await createClient();
  await supabase.rpc("mark_my_notifications_read");
  revalidatePath("/app", "layout");
}

export async function savePrefs(form: FormData) {
  await requireClient();
  const supabase = await createClient();
  await supabase.rpc("update_my_prefs", { p_push: form.get("push") === "on", p_email: form.get("email") === "on" });
  revalidatePath("/app/account");
}

// Il file è già stato caricato dal browser nella cartella del cliente;
// qui si registra il certificato, che resta "in attesa" finché lo staff non lo approva.
export async function registerCertificate(path: string, expiresOn: string | null): Promise<{ error?: string }> {
  const me = await requireClient();
  if (!path.startsWith(me.memberId + "/") || path.includes("..")) return { error: "Percorso del file non valido." };
  const supabase = await createClient();
  const { error } = await supabase.from("certificates").insert({
    member_id: me.memberId,
    file_path: path,
    expires_on: expiresOn && isISODate(expiresOn) ? expiresOn : null,
  });
  if (error) return { error: "Non sono riuscito a registrare il certificato." };
  revalidatePath("/app", "layout");
  return {};
}
