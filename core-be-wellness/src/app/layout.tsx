import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { HashSession } from "@/components/HashSession";
import { IntroSplash, WelcomeSplash } from "@/components/Splash";
import { getMe } from "@/lib/auth";

// Prima del disegno della pagina: l'animazione d'ingresso parte quando si apre l'app
// dopo almeno 2 minuti di pausa, non a ogni ricarica.
const INTRO_ONCE = `try{var k="cbw-intro",n=Date.now(),t=+localStorage.getItem(k)||0;if(n-t<12e4)document.documentElement.classList.add("no-intro");localStorage.setItem(k,n)}catch(e){}`;

const sans = Geist({ variable: "--font-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Core Be Wellness", template: "%s · Core Be Wellness" },
  description: "Gestionale e app clienti di Core Be Wellness",
  appleWebApp: { capable: true, title: "Core Be", statusBarStyle: "black-translucent" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0b0b0b",
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  const first = me?.name && !me.name.includes("@") ? me.name.trim().split(/\s+/)[0] : "";
  return (
    <html lang="it" className={sans.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: INTRO_ONCE }} />
      </head>
      <body>
        <IntroSplash hello={first ? `Ciao, ${first}!` : undefined} />
        <WelcomeSplash name={first} />
        <HashSession />
        {children}
      </body>
    </html>
  );
}
