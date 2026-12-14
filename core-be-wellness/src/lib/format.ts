// Date e importi in italiano, sempre con il fuso della palestra.
export const TZ = "Europe/Rome";

export function todayISO(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}

export function addDays(iso: string, n: number): string {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Lunedì della settimana che contiene la data. */
export function mondayOf(iso: string): string {
  const d = new Date(iso + "T12:00:00Z");
  const dow = (d.getUTCDay() + 6) % 7;
  return addDays(iso, -dow);
}

export function isISODate(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + "T12:00:00Z"));
}

const fmt = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", ...o }).format(new Date(iso + "T12:00:00Z"));

export const dayLong = (iso: string) => fmt(iso, { weekday: "long", day: "numeric", month: "long" });
export const dayShort = (iso: string) => fmt(iso, { weekday: "short", day: "numeric", month: "short" });
export const dateNum = (iso: string) => fmt(iso, { day: "2-digit", month: "2-digit", year: "numeric" });
export const time = (t: string) => t.slice(0, 5);

export function stamp(ts: string): string {
  return new Intl.DateTimeFormat("it-IT", {
    timeZone: TZ, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  }).format(new Date(ts));
}

export function euro(cents: number): string {
  return new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(cents / 100);
}

/** "12,50" o "12.50" → 1250 centesimi; null se non valido. */
export function parseEuro(s: string): number | null {
  const v = Number(s.trim().replace(/\./g, "").replace(",", "."));
  if (!isFinite(v) || v <= 0 || v > 100000) return null;
  return Math.round(v * 100);
}
