// Crea gli utenti di prova nel Supabase LOCALE (admin, trainer, cliente).
// Uso: node scripts/dev-users.mjs   (legge .env.local)
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split("\n").filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
if (!/127\.0\.0\.1|localhost/.test(env.NEXT_PUBLIC_SUPABASE_URL)) {
  console.error("Questo script è solo per il Supabase locale.");
  process.exit(1);
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

const users = [
  { email: "admin@example.com", role: "admin", name: "Titolare" },
  { email: "alessia@example.com", role: "trainer", trainer: "Alessia" },
  { email: "giulia@example.com", role: "client" },
];
for (const u of users) {
  const { data, error } = await sb.auth.admin.createUser({ email: u.email, password: "password123", email_confirm: true, user_metadata: { full_name: u.name ?? "" } });
  if (error && !/already/i.test(error.message)) throw error;
  const id = data?.user?.id ?? (await sb.auth.admin.listUsers()).data.users.find((x) => x.email === u.email).id;
  await sb.from("profiles").update({ role: u.role }).eq("id", id);
  if (u.trainer) await sb.from("trainers").update({ profile_id: id }).eq("name", u.trainer);
  console.log(`${u.email} / password123 → ${u.role}`);
}
