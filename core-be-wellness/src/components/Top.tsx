import { Brand } from "./Brand";

export function Top({ name, sub, home }: { name: string; sub: string; home: string }) {
  return (
    <header className="top">
      <Brand href={home} sub={sub} />
      <div className="sp" />
      <div className="who"><span>{name}</span></div>
      <form action="/auth/esci" method="post">
        <button>Esci</button>
      </form>
    </header>
  );
}
