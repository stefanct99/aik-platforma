import type { MejloviFilter } from "@/lib/bank-emails";
import type { MejlRed } from "@/lib/bank-emails-db";
import { MejloviBankeDesktop } from "./MejloviBankeDesktop";
import { MejloviBankeTelefon } from "./MejloviBankeTelefon";
import { OdlukaAutoSendModal } from "./OdlukaAutoSendModal";

// Dve pune grane u DOM-u (isti obrazac kao KalendarEkran) - prelom na 1280px preko CSS media querija
// u MejloviBankeDesktop/Telefon.module.css, ne preko JS provere širine. Prozor "Kako da obrađujem
// mejlove banke?" (Korak 6b, Mb9/PhMb9) je NEZAVISAN treći element - ima sopstveni CSS prelom
// (OdlukaAutoSendModal.module.css), ne deli grane sa listom ispod.
export function MejloviBankeEkran(props: {
  adresa: string;
  mejlovi: MejlRed[];
  praznoUkupno: boolean;
  poslednjiMejl: Date | null;
  aktivanFilter: MejloviFilter;
  brojevi: Record<MejloviFilter, number>;
  sada: Date;
  prikaziOdlukuProzor: boolean;
}) {
  const { prikaziOdlukuProzor, ...listaProps } = props;
  return (
    <>
      <MejloviBankeDesktop {...listaProps} />
      <MejloviBankeTelefon {...listaProps} />
      {prikaziOdlukuProzor && <OdlukaAutoSendModal />}
    </>
  );
}
