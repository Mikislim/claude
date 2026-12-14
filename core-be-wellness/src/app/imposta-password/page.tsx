import type { Metadata } from "next";
import { Brand } from "@/components/Brand";
import { PasswordForm } from "@/components/PasswordForm";

export const metadata: Metadata = { title: "Imposta password" };

export default function SetPasswordPage() {
  return (
    <div className="auth">
      <div style={{ width: "100%", maxWidth: 380 }}>
        <Brand />
        <PasswordForm />
      </div>
    </div>
  );
}
