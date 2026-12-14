import type { Metadata } from "next";
import { requireClient } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dateNum } from "@/lib/format";
import type { Certificate, Member } from "@/lib/types";
import { CertPill } from "@/components/CertPill";
import { PasswordForm } from "@/components/PasswordForm";
import { savePrefs } from "../actions";
import { CertUpload } from "./CertUpload";

export const metadata: Metadata = { title: "Account" };

export default async function Account() {
  const me = await requireClient();
  const supabase = await createClient();
  const [{ data: member }, { data: cert }] = await Promise.all([
    supabase.from("members").select("*").eq("id", me.memberId).single(),
    supabase.from("certificates").select("*").order("uploaded_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const m = member as Member;

  return (
    <>
      <h1>Account</h1>
      <section className="card">
        <h2>I tuoi dati</h2>
        <p><b>{m.full_name}</b><br /><span className="mute">{me.email}</span></p>
        {m.plan && <p className="small">Abbonamento: <b>{m.plan}</b>{m.plan_expires_on && ` · scade il ${dateNum(m.plan_expires_on)}`}</p>}
        <p className="mute small">Per cambiare email o dati personali chiedi in palestra.</p>
      </section>

      <section className="card">
        <div className="row between"><h2>Certificato medico</h2><CertPill c={cert as Certificate | null} /></div>
        <CertUpload memberId={me.memberId} />
      </section>

      <section className="card">
        <h2>Notifiche</h2>
        <form action={savePrefs}>
          <label className="check"><input type="checkbox" name="push" defaultChecked={m.notify_push} /> Notifiche sul telefono</label>
          <label className="check"><input type="checkbox" name="email" defaultChecked={m.notify_email} /> Email</label>
          <button>Salva</button>
        </form>
      </section>

      <PasswordForm stay title="Cambia password" />
    </>
  );
}
