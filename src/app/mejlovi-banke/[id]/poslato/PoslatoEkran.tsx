// Mb5/PhMb5 (Korak "Mejlovi banke 4", ekran potvrde) - klijentski omotač SAMO za appShell/TemaProvider
// (FixedThemeTogglePill treba TemaContext) - isti princip kao OdobriEkran.tsx, ali bez sopstvenog stanja
// (ovaj ekran nema forme, samo prikazuje istoriju i dva dugmeta).
"use client";

import { TemaProvider } from "@/components/app-shell/TemaContext";
import type { Tema } from "@/lib/theme";
import type { IstorijaStavka } from "@/lib/bank-emails-db";
import { PoslatoDesktop } from "./PoslatoDesktop";
import { PoslatoTelefon } from "./PoslatoTelefon";

export function PoslatoEkran({
  istorija,
  tekst,
  faktura,
  tema,
}: {
  istorija: IstorijaStavka[];
  tekst: string;
  faktura: { id: string; number: string } | null;
  tema: Tema;
}) {
  return (
    <div className="appShell" data-theme={tema === "sistem" ? undefined : tema}>
      <TemaProvider initialTema={tema}>
        <PoslatoDesktop istorija={istorija} tekst={tekst} faktura={faktura} />
        <PoslatoTelefon istorija={istorija} tekst={tekst} faktura={faktura} />
      </TemaProvider>
    </div>
  );
}
