import type { MejloviFilter } from "@/lib/bank-emails";
import type { MejlRed } from "@/lib/bank-emails-db";
import { MejloviBankeDesktop } from "./MejloviBankeDesktop";
import { MejloviBankeTelefon } from "./MejloviBankeTelefon";

// Dve pune grane u DOM-u (isti obrazac kao KalendarEkran) - prelom na 1280px preko CSS media querija
// u MejloviBankeDesktop/Telefon.module.css, ne preko JS provere širine.
export function MejloviBankeEkran(props: {
  adresa: string;
  mejlovi: MejlRed[];
  praznoUkupno: boolean;
  poslednjiMejl: Date | null;
  aktivanFilter: MejloviFilter;
  brojevi: Record<MejloviFilter, number>;
  sada: Date;
}) {
  return (
    <>
      <MejloviBankeDesktop {...props} />
      <MejloviBankeTelefon {...props} />
    </>
  );
}
