// Mejlovi banke, Korak 9i-2 ("Prodaj devize", Mb27-29/PhMb27-29) - klijentski omotač koji drži SVE stanje
// forme, isti princip kao OdobriEkran.tsx (standalone ruta, appShell/TemaProvider ovde). Prodaja NIJE
// vezana za konkretan priliv (zadatak tačka 2) - korisnik bira devizni račun i upisuje bilo koji iznos
// veći od nule (aplikacija ne vidi stanje računa).
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { TemaProvider } from "@/components/app-shell/TemaContext";
import type { Tema } from "@/lib/theme";
import type { ObavestenjeZaPrikaz } from "@/components/app-shell/Zvonce";
import { posaljiSamostalnuProdajuDevizaAction } from "@/app/(app)/mejlovi-banke/actions";
import {
  podrazumevaniNaslovZahteva,
  podrazumevanaPorukaZahteva,
  validirajProdajuDeviza,
  type GreskeProdajeDeviza,
} from "@/lib/prodaja-deviza";
import type { DevizniRacunZaProdaju } from "@/lib/prodaja-deviza-db";
import { usePregledProdajeDeviza } from "./usePregledProdajeDeviza";
import { ProdajDevizeDesktop } from "./ProdajDevizeDesktop";
import { ProdajDevizeTelefon } from "./ProdajDevizeTelefon";

function parsirajSrpskiBroj(tekst: string): number | null {
  const ociscen = tekst.trim().replace(/\./g, "").replace(",", ".");
  if (!ociscen) return null;
  const broj = Number(ociscen);
  return Number.isFinite(broj) ? broj : null;
}

export type ZajednickoProdajaProps = {
  devizniRacuni: DevizniRacunZaProdaju[];
  racunId: string;
  onRacunId: (v: string) => void;
  iznosUnos: string;
  onIznosUnos: (v: string) => void;
  adresa: string;
  onAdresa: (v: string) => void;
  naslov: string;
  onNaslov: (v: string) => void;
  poruka: string;
  onPoruka: (v: string) => void;
  kopijaMeni: boolean;
  onKopijaMeni: (v: boolean) => void;
  greske: GreskeProdajeDeviza;
  opstaGreska: string | null;
  uspesnoPoslato: { iznos: number; valuta: string; adresa: string } | null;
  uToku: boolean;
  onPosalji: () => void;
  onOdustani: () => void;
  onProdajJos: () => void;
  pregled: { src: string | null; zastareo: boolean; greska: string | null };
  pregledNijeSpreman: boolean;
};

export function ProdajDevizeEkran({
  devizniRacuni,
  tema,
  ownerName,
  ime,
  firma,
  inicijal,
  mejloviBankeBrojCekaOdobrenje,
  obavestenja,
  imaNeprocitanih,
}: {
  devizniRacuni: DevizniRacunZaProdaju[];
  tema: Tema;
  ownerName: string;
  ime: string;
  firma: string;
  inicijal: string;
  mejloviBankeBrojCekaOdobrenje: number;
  obavestenja: ObavestenjeZaPrikaz[];
  imaNeprocitanih: boolean;
}) {
  const router = useRouter();

  const [racunId, setRacunId] = useState(devizniRacuni[0]?.id ?? "");
  const [adresa, setAdresa] = useState(devizniRacuni[0]?.predlozenaAdresa ?? "");
  const [iznosUnos, setIznosUnos] = useState("");
  const [naslov, setNaslov] = useState(podrazumevaniNaslovZahteva());
  const [poruka, setPoruka] = useState(podrazumevanaPorukaZahteva(ownerName));
  const [kopijaMeni, setKopijaMeni] = useState(true);
  const [greske, setGreske] = useState<GreskeProdajeDeviza>({});
  const [opstaGreska, setOpstaGreska] = useState<string | null>(null);
  const [uspesnoPoslato, setUspesnoPoslato] = useState<{ iznos: number; valuta: string; adresa: string } | null>(null);
  const [uToku, setUToku] = useState(false);

  function promeniRacun(novId: string) {
    setRacunId(novId);
    const nov = devizniRacuni.find((r) => r.id === novId);
    setAdresa(nov?.predlozenaAdresa ?? "");
  }

  const iznosBroj = parsirajSrpskiBroj(iznosUnos);
  const iznosPara = iznosBroj != null ? Math.round(iznosBroj * 100) : null;

  const pregled = usePregledProdajeDeviza(racunId, iznosPara);
  const pregledNijeSpreman = pregled.zastareo || pregled.greska != null;

  function odustaniKlik() {
    router.push("/mejlovi-banke");
  }

  function prodajJosKlik() {
    setUspesnoPoslato(null);
    setIznosUnos("");
    setOpstaGreska(null);
    setGreske({});
  }

  async function posaljiKlik() {
    setOpstaGreska(null);
    const greskeForme = validirajProdajuDeviza({ racunId, iznos: iznosPara ?? 0, adresa });
    if (Object.keys(greskeForme).length > 0) {
      setGreske(greskeForme);
      return;
    }
    setGreske({});
    setUToku(true);
    const fd = new FormData();
    fd.set("racunId", racunId);
    fd.set("iznosPara", String(iznosPara));
    fd.set("adresa", adresa);
    fd.set("naslov", naslov);
    fd.set("poruka", poruka);
    fd.set("kopijaMeni", kopijaMeni ? "1" : "0");
    const rezultat = await posaljiSamostalnuProdajuDevizaAction(fd);
    setUToku(false);
    if ("errors" in rezultat) {
      setGreske(rezultat.errors);
      return;
    }
    if ("opstaGreska" in rezultat) {
      setOpstaGreska(rezultat.opstaGreska);
      return;
    }
    setUspesnoPoslato(rezultat);
  }

  const zajednicko: ZajednickoProdajaProps = {
    devizniRacuni,
    racunId,
    onRacunId: promeniRacun,
    iznosUnos,
    onIznosUnos: setIznosUnos,
    adresa,
    onAdresa: setAdresa,
    naslov,
    onNaslov: setNaslov,
    poruka,
    onPoruka: setPoruka,
    kopijaMeni,
    onKopijaMeni: setKopijaMeni,
    greske,
    opstaGreska,
    uspesnoPoslato,
    uToku,
    onPosalji: posaljiKlik,
    onOdustani: odustaniKlik,
    onProdajJos: prodajJosKlik,
    pregled,
    pregledNijeSpreman,
  };

  return (
    <div className="appShell" data-theme={tema === "sistem" ? undefined : tema}>
      <TemaProvider initialTema={tema}>
        <ProdajDevizeDesktop {...zajednicko} />
        <ProdajDevizeTelefon
          {...zajednicko}
          ime={ime}
          firma={firma}
          inicijal={inicijal}
          mejloviBankeBrojCekaOdobrenje={mejloviBankeBrojCekaOdobrenje}
          obavestenja={obavestenja}
          imaNeprocitanih={imaNeprocitanih}
        />
      </TemaProvider>
    </div>
  );
}
