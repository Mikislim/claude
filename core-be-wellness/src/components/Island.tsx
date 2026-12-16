"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";

const ICONS: Record<string, React.ReactNode> = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  workout: <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" />,
  euro: <path d="M17 6.5A7 7 0 1 0 17 17.5M4 10h9M4 14h9" />,
  user: (<><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4.2 4.2-6.5 8-6.5s7 2.3 8 6.5" /></>),
  cal: (<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>),
  people: (<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" /><circle cx="17" cy="9" r="2.5" /><path d="M16 14.6c2.6.2 4.6 2 5.3 5.4" /></>),
  megaphone: (<><path d="M3 10v4h4l8 4V6L7 10z" /><path d="M18 9.5a3.5 3.5 0 0 1 0 5" /></>),
  gear: (<><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></>),
};

export type NavItem = { href: string; label: string; icon: keyof typeof ICONS | string; badge?: string | number | null; exact?: boolean };

const matches = (it: NavItem, path: string) => (it.exact ? path === it.href : path === it.href || path.startsWith(it.href + "/"));

export function Island({ items, label }: { items: NavItem[]; label: string }) {
  const path = usePathname();
  // La scheda toccata diventa gialla subito, senza aspettare che la pagina sia pronta.
  // Vale solo finché l'indirizzo non cambia: poi comanda la pagina vera.
  const [tap, setTap] = useState<{ href: string; from: string } | null>(null);
  const target = tap && tap.from === path ? tap.href : null;

  const activeIndex = target !== null ? items.findIndex((it) => it.href === target) : items.findIndex((it) => matches(it, path));

  // La pillola gialla prende posizione e larghezza dalla scheda attiva, che può essere più larga delle altre.
  const navRef = useRef<HTMLElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const nav = navRef.current, pill = pillRef.current;
    if (!nav || !pill) return;
    const place = () => {
      const a = nav.querySelector<HTMLElement>("a[aria-current]");
      if (!a) return;
      pill.style.width = `${a.offsetWidth}px`;
      pill.style.transform = `translateX(${a.offsetLeft}px)`;
    };
    place();
    // Le schede cambiano larghezza con un'animazione: la pillola le segue fotogramma per fotogramma.
    const ro = new ResizeObserver(place);
    ro.observe(nav);
    nav.querySelectorAll("a").forEach((a) => ro.observe(a));
    return () => ro.disconnect();
  }, [activeIndex]);

  return (
    <nav
      ref={navRef}
      className={items.length >= 5 ? "island compact" : "island"}
      aria-label={label}
      style={{ "--n": items.length, "--i": Math.max(activeIndex, 0) } as React.CSSProperties}
    >
      <span ref={pillRef} className="island-pill" aria-hidden="true" data-on={activeIndex >= 0 ? "" : undefined} />
      {items.map((it, i) => (
        <Link
          key={it.href}
          href={it.href}
          aria-current={i === activeIndex ? "page" : undefined}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            if (!matches(it, path) || path !== it.href) setTap({ href: it.href, from: path });
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[it.icon]}</svg>
          <span className="lbl">{it.label}</span>
          {it.badge ? <span className="badge">{it.badge}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
