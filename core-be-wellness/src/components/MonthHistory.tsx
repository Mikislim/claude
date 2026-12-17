import { euro } from "@/lib/format";
import type { Charge } from "@/lib/types";

const MONTHS = ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];
const MONTHS_LONG = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

/** Quanti mesi copre un pagamento, letto dalla descrizione ("Trimestrale…" = 3). Se non si capisce, 1. */
export function monthsCovered(description: string): number {
  const d = description.toLowerCase();
  if (/annual|12 mesi/.test(d)) return 12;
  if (/semestral|6 mesi/.test(d)) return 6;
  if (/quadrimestral|4 mesi/.test(d)) return 4;
  if (/trimestral|3 mesi/.test(d)) return 3;
  if (/bimestral|2 mesi/.test(d)) return 2;
  return 1;
}

const key = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, "0")}`;
const addMonths = (k: string, n: number) => {
  const [y, m] = k.split("-").map(Number);
  const t = y * 12 + (m - 1) + n;
  return key(Math.floor(t / 12), t % 12);
};

type Month = { key: string; lessons: number; paid: boolean; due: boolean };

/** Storico mese per mese: in quali mesi il cliente è venuto e quali ha pagato. */
export function MonthHistory({ lessonDates, charges, since, today }: { lessonDates: string[]; charges: Charge[]; since: string; today: string }) {
  const nowKey = today.slice(0, 7);
  const lessons = new Map<string, number>();
  for (const d of lessonDates) lessons.set(d.slice(0, 7), (lessons.get(d.slice(0, 7)) ?? 0) + 1);

  const paid = new Set<string>(), due = new Set<string>();
  let paidCents = 0;
  for (const c of charges) {
    const start = c.due_on.slice(0, 7);
    if (c.paid_at) paidCents += c.amount_cents;
    for (let i = 0; i < monthsCovered(c.description); i++) (c.paid_at ? paid : due).add(addMonths(start, i));
  }

  const starts = [since.slice(0, 7), ...lessons.keys(), ...[...paid, ...due].filter((k) => k <= nowKey)].sort();
  const first = starts[0] && starts[0] < nowKey ? starts[0] : nowKey;
  const months: Month[] = [];
  for (let k = first; k <= nowKey; k = addMonths(k, 1)) {
    months.push({ key: k, lessons: lessons.get(k) ?? 0, paid: paid.has(k), due: due.has(k) && !paid.has(k) });
  }
  const present = months.filter((m) => m.lessons > 0);
  const paidMonths = months.filter((m) => m.paid);
  const totalLessons = present.reduce((n, m) => n + m.lessons, 0);
  const [fy, fm] = first.split("-").map(Number);

  const years = new Map<number, Month[]>();
  for (const m of months) {
    const y = Number(m.key.slice(0, 4));
    if (!years.has(y)) years.set(y, []);
    years.get(y)!.push(m);
  }

  const label = (m: Month) => `${MONTHS_LONG[Number(m.key.slice(5)) - 1]} ${m.key.slice(0, 4)}`;
  const list = (ms: Month[]) => ms.map((m) => MONTHS[Number(m.key.slice(5)) - 1] + (ms.some((x) => x.key.slice(0, 4) !== m.key.slice(0, 4)) ? " " + m.key.slice(2, 4) : "")).join(", ");

  return (
    <div className="card">
      <h2>Storico mese per mese</h2>
      <p className="small">
        Cliente da <b>{MONTHS_LONG[fm - 1]} {fy}</b> · venuto <b>{present.length} {present.length === 1 ? "mese" : "mesi"}</b> su {months.length}
        {" · "}<b>{totalLessons}</b> {totalLessons === 1 ? "lezione" : "lezioni"}
        {" · "}pagati <b>{paidMonths.length} {paidMonths.length === 1 ? "mese" : "mesi"}</b> ({euro(paidCents)})
      </p>
      {present.length > 0 && <p className="small mute">Mesi in cui è venuto: {list(present)}</p>}

      {[...years.entries()].reverse().map(([y, ms]) => (
        <div key={y} className="mh-year">
          <div className="mh-y">{y}</div>
          <div className="mh-grid">
            {Array.from({ length: 12 }, (_, i) => {
              const m = ms.find((x) => x.key === key(y, i));
              if (!m) return <div key={i} className="mh-cell off" aria-hidden="true"><span>{MONTHS[i]}</span></div>;
              const cls = m.lessons > 0 ? (m.paid ? "on paid" : "on") : m.paid ? "paid" : m.due ? "due" : "none";
              const title = `${label(m)}: ${m.lessons ? `${m.lessons} ${m.lessons === 1 ? "lezione" : "lezioni"}` : "non è venuto"}${m.paid ? ", pagato" : m.due ? ", da pagare" : ""}`;
              return (
                <div key={i} className={`mh-cell ${cls}`} title={title} aria-label={title}>
                  <span>{MONTHS[i]}</span>
                  <b>{m.lessons || "–"}</b>
                  <i>{m.paid ? "€ ✓" : m.due ? "€ !" : ""}</i>
                </div>
              );
            })}
          </div>
        </div>
      ))}

      <p className="mh-legend small mute">
        <span><i className="sw on" /> venuto</span>
        <span><i className="sw none" /> non venuto</span>
        <span>€ ✓ pagato</span>
        <span>€ ! da pagare</span>
      </p>
      <p className="small mute">I pagamenti contano dal mese di scadenza: &quot;Trimestrale&quot; copre 3 mesi, &quot;Semestrale&quot; 6, &quot;Annuale&quot; 12, gli altri 1.</p>
    </div>
  );
}
