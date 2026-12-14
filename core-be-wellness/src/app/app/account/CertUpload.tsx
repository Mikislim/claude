"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { registerCertificate } from "../actions";

export function CertUpload({ memberId }: { memberId: string }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const router = useRouter();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) return setMsg({ ok: false, text: "Scegli un file." });
    if (file.size > 10 * 1024 * 1024) return setMsg({ ok: false, text: "Il file supera i 10 MB." });

    setBusy(true);
    setMsg(null);
    const ext = (file.name.split(".").pop() || "pdf").toLowerCase().replace(/[^a-z0-9]/g, "");
    const path = `${memberId}/${Date.now()}.${ext}`;
    const { error } = await createClient().storage.from("certificates").upload(path, file, { contentType: file.type });
    if (error) {
      setBusy(false);
      return setMsg({ ok: false, text: "Caricamento non riuscito. Usa un PDF o una foto (JPG, PNG)." });
    }
    const res = await registerCertificate(path, String(form.get("expires") || "") || null);
    setBusy(false);
    if (res.error) return setMsg({ ok: false, text: res.error });
    setMsg({ ok: true, text: "Certificato inviato: la palestra lo controllerà a breve." });
    (e.target as HTMLFormElement).reset();
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit}>
      {msg && <p className={`msg ${msg.ok ? "ok" : "bad"}`}>{msg.text}</p>}
      <label>
        File del certificato (PDF o foto)
        <input name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/heic" required />
      </label>
      <label>
        Data di scadenza
        <input name="expires" type="date" />
      </label>
      <button className="primary" disabled={busy}>{busy ? "Carico…" : "Carica certificato"}</button>
    </form>
  );
}
