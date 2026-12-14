import type { Metadata } from "next";
import { Brand } from "@/components/Brand";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Accedi" };

const NOTICES: Record<string, string> = {
  nomember: "Il tuo account non è ancora collegato a una scheda cliente. Chiedi in palestra.",
  link: "Il link non è valido o è scaduto. Chiedine uno nuovo.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const { e } = await searchParams;
  return (
    <div className="auth">
      <div style={{ width: "100%", maxWidth: 380 }}>
        <Brand />
        <LoginForm notice={e ? NOTICES[e] : undefined} />
      </div>
    </div>
  );
}
