// Kalendar (Korak 10f-1, ispravka izgleda; uskladi sa okvirima, Lista/Godina runda) - ulazna tačka:
// desktop i telefon su DVA POTPUNO ODVOJENA rasporeda (ne samo CSS reflow jedne mreže - zadatak
// eksplicitno traži različitu strukturu: desktop ima obeleženu mrežu sa tekstom događaja, telefon samo
// brojeve i tačke) - isti princip kao Zvonce.tsx (panel/sheet), samo ovde cela stranica ima dva bloka,
// ne samo jedan panel. Lista je sad JEDNA kartica sa čipovima/dugmadima na OBA uređaja (Li1/PhLi1).
import type { PodaciMeseca, PodaciGodine, DetaljDrzave, DetaljFakture, DetaljMog } from "@/lib/kalendar-db";
import type { KalendarDogadjaj, ListaFilter } from "@/lib/kalendar";
import { KalendarDesktop } from "./KalendarDesktop";
import { KalendarTelefon } from "./KalendarTelefon";

export type Pogled = "mesec" | "lista" | "godina";
export type { ListaFilter };

export type PodsetniciStanje = {
  obavestenjeUAplikaciji: boolean;
  sedamDana: boolean;
  triDana: boolean;
  naDan: boolean;
};

export function KalendarEkran({
  podaci,
  podaciGodine,
  godina,
  danas,
  pogled,
  listaFilter,
  listaDogadjaji,
  izabraniDan,
  detaljDrzave,
  detaljFakture,
  detaljMog,
  noviDogadjajOtvoren,
  podsetnici,
}: {
  podaci: PodaciMeseca;
  podaciGodine: PodaciGodine | null;
  godina: number;
  danas: Date;
  pogled: Pogled;
  listaFilter: ListaFilter;
  listaDogadjaji: KalendarDogadjaj[];
  izabraniDan: Date | null;
  detaljDrzave: DetaljDrzave | null;
  detaljFakture: DetaljFakture | null;
  detaljMog: DetaljMog | null;
  noviDogadjajOtvoren: boolean;
  podsetnici: PodsetniciStanje | null;
}) {
  return (
    <>
      <KalendarDesktop
        podaci={podaci}
        podaciGodine={podaciGodine}
        godina={godina}
        danas={danas}
        pogled={pogled}
        listaFilter={listaFilter}
        listaDogadjaji={listaDogadjaji}
        izabraniDan={izabraniDan}
        detaljDrzave={detaljDrzave}
        detaljFakture={detaljFakture}
        detaljMog={detaljMog}
        noviDogadjajOtvoren={noviDogadjajOtvoren}
        podsetnici={podsetnici}
      />
      <KalendarTelefon
        podaci={podaci}
        podaciGodine={podaciGodine}
        godina={godina}
        danas={danas}
        pogled={pogled}
        listaFilter={listaFilter}
        listaDogadjaji={listaDogadjaji}
        izabraniDan={izabraniDan}
        detaljDrzave={detaljDrzave}
        detaljFakture={detaljFakture}
        detaljMog={detaljMog}
        noviDogadjajOtvoren={noviDogadjajOtvoren}
        podsetnici={podsetnici}
      />
    </>
  );
}
