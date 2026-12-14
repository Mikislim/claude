import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Island } from "@/components/Island";
import { Top } from "@/components/Top";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const me = await requireStaff();
  const supabase = await createClient();
  const [{ count: unpaid }, { count: certs }] = await Promise.all([
    supabase.from("charges").select("id", { count: "exact", head: true }).is("paid_at", null),
    supabase.from("certificates").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);

  return (
    <>
      <Top name={me.name} sub={me.role === "admin" ? "Gestionale · Admin" : "Gestionale · Trainer"} home="/staff" />
      <div className="shell">
        <Island
          label="Gestionale"
          items={[
            { href: "/staff", label: "Oggi", icon: "home", exact: true, badge: certs || null },
            { href: "/staff/calendario", label: "Calendario", icon: "cal" },
            { href: "/staff/clienti", label: "Clienti", icon: "people" },
            { href: "/staff/pagamenti", label: "Pagamenti", icon: "euro", badge: unpaid || null },
            { href: "/staff/avvisi", label: "Avvisi", icon: "megaphone" },
            { href: "/staff/impostazioni", label: "Orario", icon: "gear" },
          ]}
        />
        <main>{children}</main>
      </div>
    </>
  );
}
