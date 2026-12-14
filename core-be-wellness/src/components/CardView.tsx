import type { Exercise } from "@/lib/types";

export function CardView({ exercises, note }: { exercises: Exercise[]; note: string | null }) {
  return (
    <div>
      {exercises.length > 0 && (
        <table>
          <thead><tr><th>Esercizio</th><th>Serie × rip.</th><th>Carico</th></tr></thead>
          <tbody>
            {exercises.map((e, i) => (
              <tr key={i}><td>{e.n}</td><td>{e.sr}</td><td>{e.kg}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      {note && <p className="small" style={{ marginTop: 8 }}><b>Note del trainer:</b> {note}</p>}
    </div>
  );
}
