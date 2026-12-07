import type { PodesavanjaSlanjaPodaci } from "@/lib/bank-emails-podesavanja-db";
import { PodesavanjaSlanjaDesktop } from "./PodesavanjaSlanjaDesktop";
import { PodesavanjaSlanjaTelefon } from "./PodesavanjaSlanjaTelefon";

// Dve pune grane u DOM-u (isti obrazac kao MejloviBankeEkran) - prelom na 1280px preko CSS media querija.
export function PodesavanjaSlanjaEkran({ podaci }: { podaci: PodesavanjaSlanjaPodaci }) {
  return (
    <>
      <PodesavanjaSlanjaDesktop podaci={podaci} />
      <PodesavanjaSlanjaTelefon podaci={podaci} />
    </>
  );
}
