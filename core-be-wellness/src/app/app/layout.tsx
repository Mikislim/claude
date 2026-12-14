import { requireClient } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { todayISO } from "@/lib/format";
import { Island } from "@/components/Island";
import { Top } from "@/components/Top";

export default async function ClientLayout({ children }: { children: React.ReactNode }) {
  const me = await requireClient();
  const supabase = await createClient();
  const [{ count: unpaid }, { data: cert }] = await Promise.all([
    supabase.from("charges").select("id", { count: "exact", head: true }).is("paid_at", null),
    supabase.from("certificates").select("status, expires_on").order("uploaded_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const certIssue = !cert || cert.status === "rejected" || (cert.expires_on !== null && cert.expires_on < todayISO());

  return (
    <div className="client">
      <Top name={me.name} sub="La tua area" home="/app" />
      <div className="shell">
        <main>{children}</main>
        <Island
          label="Sezioni"
          items={[
            { href: "/app", label: "Home", icon: "home", exact: true },
            { href: "/app/allenamenti", label: "Allenamenti", icon: "workout" },
            { href: "/app/pagamenti", label: "Pagamenti", icon: "euro", badge: unpaid || null },
            { href: "/app/account", label: "Account", icon: "user", badge: certIssue ? "!" : null },
          ]}
        />
      </div>
    </div>
  );
}
