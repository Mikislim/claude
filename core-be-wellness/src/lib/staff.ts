import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Trainer } from "./types";

/** Crea dal calendario fisso le lezioni mancanti dell'intervallo. */
export async function ensureSessions(supabase: SupabaseClient, from: string, to: string) {
  await supabase.rpc("generate_sessions", { p_from: from, p_to: to });
}

export async function loadTrainers(supabase: SupabaseClient) {
  const { data } = await supabase.from("trainers").select("*").order("name");
  const list = (data as Trainer[] | null) ?? [];
  return { list, byId: new Map(list.map((t) => [t.id, t])) };
}

export const WEEKDAYS = ["", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica"];
export const INACTIVE_DAYS = 60;
