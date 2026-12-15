/** Si rimonta a ogni cambio di pagina: fa entrare il contenuto con una breve animazione. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
