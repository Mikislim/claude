import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { HashSession } from "@/components/HashSession";
import { IntroSplash, WelcomeSplash } from "@/components/Splash";

// Prima del disegno della pagina: l'animazione d'ingresso si vede una sola volta per sessione.
const INTRO_ONCE = `try{if(sessionStorage.getItem("cbw-intro"))document.documentElement.classList.add("no-intro");else sessionStorage.setItem("cbw-intro","1")}catch(e){}`;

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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it" className={sans.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: INTRO_ONCE }} />
      </head>
      <body>
        <IntroSplash />
        <WelcomeSplash />
        <HashSession />
        {children}
      </body>
    </html>
  );
}
