"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/** Logo animato. Server e client lo disegnano uguale. */
function SplashBody({ hello }: { hello?: string }) {
  return (
    <div className="splash-in">
      <div className="logo">CB</div>
      <div className="name">CORE BE WELLNESS</div>
      {hello && <div className="hello">{hello}</div>}
      <div className="bar" />
    </div>
  );
}

/**
 * Ingresso all'apertura dell'app: solo CSS, così parte prima ancora che la pagina sia interattiva.
 * Lo script nel layout aggiunge "no-intro" se l'app è stata aperta da poco.
 */
export function IntroSplash({ hello }: { hello?: string }) {
  return (
    <div className="splash intro" aria-hidden="true">
      <SplashBody hello={hello} />
    </div>
  );
}

export const WELCOME_EVENT = "cbw:welcome";

/** Benvenuto dopo il login: resta sopra la pagina mentre si carica la propria area. */
const PAUSE_MS = 2 * 60 * 1000;

/**
 * Benvenuto dopo il login, e anche quando l'app torna in primo piano dopo una pausa:
 * su iPhone l'app installata spesso non si ricarica, si "risveglia" dov'era.
 */
export function WelcomeSplash({ name = "" }: { name?: string }) {
  const [show, setShow] = useState<{ name: string; key: number; resume?: boolean } | null>(null);
  const router = useRouter();

  useEffect(() => {
    const on = (e: Event) => setShow({ name: (e as CustomEvent<string>).detail ?? "", key: Date.now() });
    const vis = () => {
      try {
        if (document.visibilityState === "hidden") { localStorage.setItem("cbw-hidden", String(Date.now())); return; }
        const away = Date.now() - (Number(localStorage.getItem("cbw-hidden")) || Date.now());
        localStorage.removeItem("cbw-hidden");
        if (away < PAUSE_MS) return;
        localStorage.setItem("cbw-intro", String(Date.now()));
        setShow({ name, key: Date.now(), resume: true });
        router.refresh(); // intanto aggiorna i dati della pagina
      } catch { /* storage non disponibile */ }
    };
    window.addEventListener(WELCOME_EVENT, on);
    document.addEventListener("visibilitychange", vis);
    return () => { window.removeEventListener(WELCOME_EVENT, on); document.removeEventListener("visibilitychange", vis); };
  }, [name, router]);

  if (!show) return null;
  return (
    <div className="splash welcome" key={show.key} role="status" onAnimationEnd={(e) => e.target === e.currentTarget && setShow(null)}>
      <SplashBody hello={show.name ? `Ciao, ${show.name}!` : show.resume ? undefined : "Bentornato!"} />
    </div>
  );
}
