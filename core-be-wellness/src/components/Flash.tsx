// Messaggio di esito dopo un salvataggio (?ok=… oppure ?err=… nell'indirizzo)
export function Flash({ sp }: { sp: { ok?: string; err?: string } }) {
  if (sp.err) return <p className="msg bad" role="alert">{sp.err}</p>;
  if (sp.ok) return <p className="msg ok" role="status">{sp.ok}</p>;
  return null;
}

export type FlashParams = Promise<{ ok?: string; err?: string; [k: string]: string | undefined }>;
