import type { Metadata } from "next";
import { Inter, Manrope } from "next/font/google";
import Script from "next/script";
import { SKRIPTA_BEZ_TREPERENJA } from "@/components/auth-shell/tema-prijava";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "tvoj AI knjigovođa",
  description: "AI knjigovođa za paušalce",
};

const manrope = Manrope({
  subsets: ["latin", "latin-ext"],
  weight: ["700", "800"],
  variable: "--font-manrope",
});

const inter = Inter({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "600"],
  variable: "--font-inter",
});

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="sr" className={`${manrope.variable} ${inter.variable}`}>
      {/* Ekstenzije pregledača (npr. Grammarly) ubacuju svoje atribute u <body> pre nego što React
          hidrira stranicu, što inače ispisuje lažno upozorenje o neslaganju - to upozorenje se odnosi
          samo na njih, ne na stvarnu grešku u ovoj aplikaciji. */}
      <body suppressHydrationWarning>
        {/* Ispravka (istraga "1 Issue" u Next.js dev overlay-u, Korak 8b): skripta protiv "treperenja" teme
            na stranicama prijave/registracije/reseta (AuthShell, auth-shell/tema-prijava.ts) je RANIJE bila
            običan <script> JSX unutar AuthShell-a - React takav element nikad zaista ne izvršava na
            klijentu (samo ga ubaci u DOM), što je davalo i upozorenje u konzoli i (pri klijentskoj
            navigaciji NA stranicu prijave) stvaran bag - tema bi trepnula nazad na sistemsku. next/script
            sa strategy="beforeInteractive" MORA biti u korenskom layout-u (Next.js pravilo/lint) - ovde je
            bezopasna na SVAKOJ drugoj stranici (uključujući (app), koja temu čita server-side iz sesije,
            bez ove skripte) jer je sama skripta uslovna: ništa ne radi ako #auth-shell-root ne postoji u
            DOM-u (videti SKRIPTA_BEZ_TREPERENJA). */}
        <Script id="tema-prijave-bez-treperenja" strategy="beforeInteractive">
          {SKRIPTA_BEZ_TREPERENJA}
        </Script>
        {children}
      </body>
    </html>
  );
}
