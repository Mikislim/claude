import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import type { Role } from "./types";

export type Me = {
  userId: string; email: string; role: Role; name: string; memberId: string | null; trainerId: string | null;
  /** Password temporanea data dallo staff: va cambiata al primo accesso */
  mustChange: boolean;
};

// Chi è l'utente collegato (una sola lettura per richiesta).
export const getMe = cache(async (): Promise<Me | null> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;

  const [{ data: profile }, { data: member }, { data: trainer }] = await Promise.all([
    supabase.from("profiles").select("role, full_name").eq("id", auth.user.id).maybeSingle(),
    supabase.from("members").select("id, full_name").eq("profile_id", auth.user.id).maybeSingle(),
    supabase.from("trainers").select("id, name").eq("profile_id", auth.user.id).maybeSingle(),
  ]);

  return {
    userId: auth.user.id,
    email: auth.user.email ?? "",
    role: (profile?.role as Role) ?? "client",
    name: trainer?.name || member?.full_name || profile?.full_name || auth.user.email || "",
    memberId: member?.id ?? null,
    trainerId: trainer?.id ?? null,
    mustChange: auth.user.user_metadata?.must_change_password === true,
  };
});

export const isStaffRole = (r: Role) => r === "admin" || r === "trainer";

export async function requireStaff(): Promise<Me> {
  const me = await getMe();
  if (!me) redirect("/login");
  if (me.mustChange) redirect("/imposta-password");
  if (!isStaffRole(me.role)) redirect("/app");
  return me;
}

export async function requireClient(): Promise<Me & { memberId: string }> {
  const me = await getMe();
  if (!me) redirect("/login");
  if (me.mustChange) redirect("/imposta-password");
  if (isStaffRole(me.role)) redirect("/staff");
  if (!me.memberId) redirect("/login?e=nomember");
  return me as Me & { memberId: string };
}
