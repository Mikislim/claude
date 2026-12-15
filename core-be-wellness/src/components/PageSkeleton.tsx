/** Scheletro mostrato subito mentre il server prepara la pagina. */
export function PageSkeleton() {
  return (
    <div className="skel" aria-busy="true" aria-label="Caricamento">
      <div className="skel-line" style={{ width: "42%", height: 28 }} />
      <div className="skel-card" />
      <div className="skel-card" style={{ height: 120 }} />
      <div className="skel-card" style={{ height: 90 }} />
    </div>
  );
}
