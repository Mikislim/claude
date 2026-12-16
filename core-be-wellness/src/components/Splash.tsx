"use client";
import { useEffect, useState } from "react";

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
export function WelcomeSplash() {
  const [show, setShow] = useState<{ name: string; key: number } | null>(null);

  useEffect(() => {
    const on = (e: Event) => setShow({ name: (e as CustomEvent<string>).detail ?? "", key: Date.now() });
    window.addEventListener(WELCOME_EVENT, on);
    return () => window.removeEventListener(WELCOME_EVENT, on);
  }, []);

  if (!show) return null;
  return (
    <div className="splash welcome" key={show.key} role="status" onAnimationEnd={(e) => e.target === e.currentTarget && setShow(null)}>
      <SplashBody hello={show.name ? `Ciao, ${show.name}!` : "Bentornato!"} />
    </div>
  );
}
