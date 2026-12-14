import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { HashSession } from "@/components/HashSession";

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
    <html lang="it" className={sans.variable}>
      <body>
        <HashSession />
        {children}
      </body>
    </html>
  );
}
