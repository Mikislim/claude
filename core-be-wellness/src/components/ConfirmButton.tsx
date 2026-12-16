"use client";

/** Pulsante dentro un form che chiede conferma prima di inviarlo. */
export function ConfirmButton({ message, className = "link danger", children }: { message: string; className?: string; children: React.ReactNode }) {
  return (
    <button className={className} onClick={(e) => { if (!confirm(message)) e.preventDefault(); }}>
      {children}
    </button>
  );
}
