// Kalendar (Korak 10f-1, ispravka izgleda) - ulazna tačka: desktop i telefon su DVA POTPUNO ODVOJENA
// rasporeda (ne samo CSS reflow jedne mreže - zadatak eksplicitno traži različitu strukturu: desktop ima
// obeleženu mrežu sa tekstom događaja, telefon samo brojeve i tačke; desktop Lista je JEDNA kartica sa
// čipovima/dugmadima, telefon su ODVOJENE kartice bez čipova/dugmadi) - isti princip kao
// Zvonce.tsx (panel/sheet), samo ovde cela stranica ima dva bloka, ne samo jedan panel.
import type { PodaciMeseca, DetaljDrzave, DetaljFakture } from "@/lib/kalendar-db";
import type { KalendarDogadjaj, ListaFilter } from "@/lib/kalendar";
import { KalendarDesktop } from "./KalendarDesktop";
import { KalendarTelefon } from "./KalendarTelefon";

export type Pogled = "mesec" | "lista" | "godina";
export type { ListaFilter };

export function KalendarEkran({
  podaci,
  danas,
  pogled,
  listaFilter,
  listaDogadjaji,
  izabraniDan,
  detaljDrzave,
  detaljFakture,
}: {
  podaci: PodaciMeseca;
  danas: Date;
  pogled: Pogled;
  listaFilter: ListaFilter;
  listaDogadjaji: KalendarDogadjaj[];
  izabraniDan: Date | null;
  detaljDrzave: DetaljDrzave | null;
  detaljFakture: DetaljFakture | null;
}) {
  return (
    <>
      <KalendarDesktop
        podaci={podaci}
        danas={danas}
        pogled={pogled}
        listaFilter={listaFilter}
        listaDogadjaji={listaDogadjaji}
        izabraniDan={izabraniDan}
        detaljDrzave={detaljDrzave}
        detaljFakture={detaljFakture}
      />
      <KalendarTelefon
        podaci={podaci}
        danas={danas}
        pogled={pogled}
        listaDogadjaji={listaDogadjaji}
        izabraniDan={izabraniDan}
        detaljDrzave={detaljDrzave}
        detaljFakture={detaljFakture}
      />
    </>
  );
}
