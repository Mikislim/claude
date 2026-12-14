import { dateNum, todayISO } from "@/lib/format";
import type { Certificate } from "@/lib/types";

export function CertPill({ c }: { c: Pick<Certificate, "status" | "expires_on"> | null }) {
  if (!c) return <span className="pill bad">Mancante</span>;
  if (c.status === "pending") return <span className="pill warn">In verifica</span>;
  if (c.status === "rejected") return <span className="pill bad">Da rifare</span>;
  if (c.expires_on && c.expires_on < todayISO()) return <span className="pill bad">Scaduto il {dateNum(c.expires_on)}</span>;
  return <span className="pill ok">Valido{c.expires_on ? ` fino al ${dateNum(c.expires_on)}` : ""}</span>;
}
