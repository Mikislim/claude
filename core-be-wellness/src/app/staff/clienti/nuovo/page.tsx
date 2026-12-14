import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadTrainers } from "@/lib/staff";
import { Flash, type FlashParams } from "@/components/Flash";
import { MemberForm } from "@/components/MemberForm";

export const metadata: Metadata = { title: "Nuovo cliente" };

export default async function NewMember({ searchParams }: { searchParams: FlashParams }) {
  const sp = await searchParams;
  await requireStaff();
  const tr = await loadTrainers(await createClient());
  return (
    <>
      <Flash sp={sp} />
      <p><Link href="/staff/clienti" className="small">← Clienti</Link></p>
      <h1>Nuovo cliente</h1>
      <p className="mute">Dopo averlo creato puoi dargli gli appuntamenti fissi e invitarlo all&apos;app.</p>
      <section className="card"><MemberForm trainers={tr.list.filter((t) => t.active)} /></section>
    </>
  );
}
