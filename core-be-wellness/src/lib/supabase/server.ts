import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { supabaseEnv } from "./env";

// Client legato all'utente che fa la richiesta: rispetta sempre le regole RLS.
export async function createClient() {
  const cookieStore = await cookies();
  const { url, key } = supabaseEnv();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Chiamato da un Server Component: la sessione la aggiorna il proxy.
        }
      },
    },
  });
}

// Client con chiave segreta: salta le regole RLS. Usarlo solo dopo aver
// verificato che chi chiama è staff, e solo per le operazioni di auth.
export function createSecretClient() {
  const { url } = supabaseEnv();
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("Manca SUPABASE_SECRET_KEY");
  return createAdminClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}
