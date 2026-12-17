// Mejlovi banke, Korak "Mejlovi banke 4" ("Odobri i pošalji banci", Mb4/Mb12/PhMb4/PhMb12) - klijentski
// omotač koji drži SVE stanje forme (adresa/naslov/poruka/kopijaMeni/aktivni tab/izmena iznosa) na jednom
// mestu i prosleđuje ga i Desktop i Telefon grani (OBE su uvek u DOM-u, prelom na 1280px preko CSS-a, isti
// obrazac kao MejloviBankeEkran.tsx) - da se stanje ne izgubi/udvostruči ako se prozor promeni širinu
// tačno na granici. Ovde je i appShell/TemaProvider omotač (standalone ruta, van (app) grupe - isti
// princip kao PosaljiPonovoClient.tsx).
"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { TemaProvider } from "@/components/app-shell/TemaContext";
import type { Tema } from "@/lib/theme";
import type { ObavestenjeZaPrikaz } from "@/components/app-shell/Zvonce";
import { odobriISaljiAction, promeniIznosProdajeAction } from "@/app/(app)/mejlovi-banke/actions";
import {
  izracunajPrilozi,
  nazivFajlaPriloga,
  podrazumevanaPoruka,
  podrazumevaniNaslov,
  validirajIznosProdaje,
  type GreskeForme,
  type NazivPriloga,
} from "@/lib/mejl-banke-odobri";
import { formatNovacPunoKod } from "@/lib/money";
import { izracunajProdajuDeviza, formatProcenatCeo, type NalogZaProdajuDevizaPodaci } from "@/lib/mejl-banke-dokumenti";
import type { InvoiceDocProps } from "@/components/invoice/InvoiceDoc";
import type { PregledObrascaBanke } from "./usePregledObrascaBanke";
import { usePregledObrascaBanke } from "./usePregledObrascaBanke";
import { OdobriDesktop } from "./OdobriDesktop";
import { OdobriTelefon } from "./OdobriTelefon";

export type MejlZaOdobri = {
  subject: string;
  senderEmail: string;
  replyTo: string;
  amount: number | null;
  currency: string | null;
  posiljalac: string;
  invoiceNumber: string | null;
  fxProdatoAmount: number | null;
};

function parsirajSrpskiBroj(tekst: string): number | null {
  const ociscen = tekst.trim().replace(/\./g, "").replace(",", ".");
  if (!ociscen) return null;
  const broj = Number(ociscen);
  return Number.isFinite(broj) ? broj : null;
}

// Zajedničke props (sve sem bed'a/zvonca/BottomNav-a, koji su SAMO telefonski) - deljeno između
// OdobriDesktop.tsx i OdobriTelefon.tsx, da se tip ne duplira na dva mesta.
export type ZajednickoProps = {
  id: string;
  mejl: MejlZaOdobri;
  fakturaDoc: InvoiceDocProps | null;
  prodajaPodaci: NalogZaProdajuDevizaPodaci | null;
  prilozi: NazivPriloga[];
  aktivniTab: NazivPriloga;
  onTab: (tab: NazivPriloga) => void;
  adresa: string;
  onAdresa: (v: string) => void;
  naslov: string;
  onNaslov: (v: string) => void;
  poruka: string;
  onPoruka: (v: string) => void;
  jeDinarski: boolean;
  partijaKnjizenja: string;
  onPartijaKnjizenja: (v: string) => void;
  kopijaMeni: boolean;
  onKopijaMeni: (v: boolean) => void;
  greske: GreskeForme;
  opstaGreska: string | null;
  uToku: boolean;
  onOdobriIPosalji: () => void;
  onOdlozi: () => void;
  proracunProdaje: { ostajeAmount: number; procenat: number } | null;
  prodajemTekst: string | null;
  ostajeTekst: string | null;
  editujIznos: boolean;
  onEditujIznos: () => void;
  iznosUnos: string;
  onIznosUnos: (v: string) => void;
  iznosGreska: string | null;
  uTokuIznos: boolean;
  onSacuvajIznos: () => void;
  onOtkaziIznos: () => void;
  nazivFajla: (vrsta: NazivPriloga) => string;
  pregledRaspored: PregledObrascaBanke;
  pregledProdaja: PregledObrascaBanke | null;
  // Korak 8h, zadatak tačka 1: "Odobri i pošalji" onemogućeno (postojeći stil) dok pregled ne odgovara
  // trenutnoj vrednosti (zastareo) ILI dok pravi obrazac uopšte ne može da se pripremi (greška) - NIKAD
  // se ne šalje nešto što pregled nije uspeo da potvrdi.
  pregledNijeSpreman: boolean;
};

export function OdobriEkran({
  id,
  mejl,
  fakturaDoc,
  prodajaPodaci,
  tema,
  ownerName,
  ime,
  firma,
  inicijal,
  mejloviBankeBrojCekaOdobrenje,
  obavestenja,
  imaNeprocitanih,
}: {
  id: string;
  mejl: MejlZaOdobri;
  fakturaDoc: InvoiceDocProps | null;
  prodajaPodaci: NalogZaProdajuDevizaPodaci | null;
  tema: Tema;
  // Potpis u podrazumevanoj poruci i "Nalogodavac" na dokumentima (biznis.ownerName) - NIJE isto što i
  // "ime" ispod (session.user.name, samo za pozdrav/avatar u TopBar-u/BottomNav-u).
  ownerName: string;
  ime: string;
  firma: string;
  inicijal: string;
  mejloviBankeBrojCekaOdobrenje: number;
  obavestenja: ObavestenjeZaPrikaz[];
  imaNeprocitanih: boolean;
}) {
  const router = useRouter();

  const [adresa, setAdresa] = useState(mejl.replyTo);
  const [naslov, setNaslov] = useState(podrazumevaniNaslov(mejl.subject));
  const [poruka, setPoruka] = useState(
    podrazumevanaPoruka({
      amount: mejl.amount,
      currency: mejl.currency,
      posiljalac: mejl.posiljalac,
      invoiceNumber: mejl.invoiceNumber,
      ownerName,
    }),
  );
  // Podrazumevano štriklirano (zadatak - Mb4/Mb12/PhMb4/PhMb12 frejmovi je prikazuju štrikliranu).
  const [kopijaMeni, setKopijaMeni] = useState(true);
  const jeDinarski = mejl.currency === "RSD";
  // Partija knjiženja (Korak 8g, zadatak tačka 2) - OBAVEZNA samo za dinarski priliv, unosi se ovde (nema
  // drugog izvora). Pregled pre slanja (desni papir) se preračunava ispod dok korisnik kuca, da uvek
  // prikazuje TAČNU verziju koja će biti poslata (zadatak tačka 3).
  const [partijaKnjizenja, setPartijaKnjizenja] = useState("");
  const [greske, setGreske] = useState<GreskeForme>({});
  const [opstaGreska, setOpstaGreska] = useState<string | null>(null);
  const [uToku, setUToku] = useState(false);

  // Prodaja deviza (Mb12/PhMb12, samo kad postoji fxProdatoAmount): podrazumevani tab je "prodaja" kad je
  // prodaja DELIMIČNA (prototip/js/mejlovi.js - ApproveSendPanel), inače "raspored". Računa se JEDNOM pri
  // učitavanju - dalje je to obično stanje klika na tab.
  const prilozi = useMemo(
    () => izracunajPrilozi({ invoiceNumber: mejl.invoiceNumber, jeDinarski }),
    [mejl.invoiceNumber, jeDinarski],
  );
  const [aktivniTab, setAktivniTab] = useState<NazivPriloga>(() => {
    const delimicna = mejl.fxProdatoAmount != null && mejl.amount != null && mejl.fxProdatoAmount < mejl.amount;
    return delimicna ? "prodaja" : "raspored";
  });

  const proracunProdaje =
    mejl.fxProdatoAmount != null && mejl.amount != null
      ? izracunajProdajuDeviza(mejl.amount, mejl.fxProdatoAmount)
      : null;

  // Pregled pravog popunjenog obrasca (Korak 8h, zadatak tačka 1/3) - "raspored" zavisi od partije
  // knjiženja SAMO kod dinarskog priliva (devizni je nepromenjen posle učitavanja, pa se debounce ovde
  // svodi na JEDAN zahtev pri montiranju). "prodaja" (Zahtev) postoji samo kad je priliv devizni.
  const pregledRaspored = usePregledObrascaBanke(id, "raspored", jeDinarski ? partijaKnjizenja : undefined);
  const jePronadjenaProdaja = prilozi.includes("prodaja");
  const pregledProdajaSirovo = usePregledObrascaBanke(id, "prodaja", undefined, jePronadjenaProdaja);
  const pregledProdaja = jePronadjenaProdaja ? pregledProdajaSirovo : null;
  const pregledNijeSpreman =
    pregledRaspored.zastareo || pregledRaspored.greska != null || Boolean(pregledProdaja?.zastareo || pregledProdaja?.greska);

  const [editujIznos, setEditujIznos] = useState(false);
  const [iznosUnos, setIznosUnos] = useState(
    mejl.fxProdatoAmount != null ? (mejl.fxProdatoAmount / 100).toLocaleString("sr-RS", { minimumFractionDigits: 2 }) : "",
  );
  const [iznosGreska, setIznosGreska] = useState<string | null>(null);
  const [uTokuIznos, setUTokuIznos] = useState(false);

  async function sacuvajIznosKlik() {
    if (mejl.amount == null) return;
    const broj = parsirajSrpskiBroj(iznosUnos);
    if (broj == null) {
      setIznosGreska("Upiši ispravan iznos.");
      return;
    }
    const iznosCenti = Math.round(broj * 100);
    const greska = validirajIznosProdaje(iznosCenti, mejl.amount);
    if (greska) {
      setIznosGreska(greska);
      return;
    }
    setIznosGreska(null);
    setUTokuIznos(true);
    const rezultat = await promeniIznosProdajeAction(id, iznosCenti);
    setUTokuIznos(false);
    if (!rezultat.ok) {
      setIznosGreska(rezultat.greska);
      return;
    }
    setEditujIznos(false);
    router.refresh();
  }

  function otkaziIznosKlik() {
    setEditujIznos(false);
    setIznosGreska(null);
    setIznosUnos(mejl.fxProdatoAmount != null ? (mejl.fxProdatoAmount / 100).toLocaleString("sr-RS", { minimumFractionDigits: 2 }) : "");
  }

  function odloziKlik() {
    router.push(`/mejlovi-banke/${id}`);
  }

  async function odobriIPosaljiKlik() {
    setOpstaGreska(null);
    setUToku(true);
    const fd = new FormData();
    fd.set("adresa", adresa);
    fd.set("naslov", naslov);
    fd.set("poruka", poruka);
    fd.set("kopijaMeni", kopijaMeni ? "1" : "0");
    fd.set("partijaKnjizenja", partijaKnjizenja);
    const rezultat = await odobriISaljiAction(id, fd);
    setUToku(false);
    if ("errors" in rezultat) {
      setGreske(rezultat.errors);
      return;
    }
    setOpstaGreska(rezultat.opstaGreska);
  }

  const zajednicko: ZajednickoProps = {
    id,
    mejl,
    fakturaDoc,
    prodajaPodaci,
    prilozi,
    aktivniTab,
    onTab: setAktivniTab,
    adresa,
    onAdresa: setAdresa,
    naslov,
    onNaslov: setNaslov,
    poruka,
    onPoruka: setPoruka,
    jeDinarski,
    partijaKnjizenja,
    onPartijaKnjizenja: setPartijaKnjizenja,
    kopijaMeni,
    onKopijaMeni: setKopijaMeni,
    greske,
    opstaGreska,
    uToku,
    onOdobriIPosalji: odobriIPosaljiKlik,
    onOdlozi: odloziKlik,
    proracunProdaje,
    prodajemTekst:
      mejl.fxProdatoAmount != null && mejl.currency && proracunProdaje
        ? `${formatNovacPunoKod(mejl.fxProdatoAmount, mejl.currency)} (${formatProcenatCeo(proracunProdaje.procenat)} %)`
        : null,
    ostajeTekst:
      mejl.currency && proracunProdaje ? formatNovacPunoKod(proracunProdaje.ostajeAmount, mejl.currency) : null,
    editujIznos,
    onEditujIznos: () => setEditujIznos(true),
    iznosUnos,
    onIznosUnos: setIznosUnos,
    iznosGreska,
    uTokuIznos,
    onSacuvajIznos: sacuvajIznosKlik,
    onOtkaziIznos: otkaziIznosKlik,
    nazivFajla: (vrsta: NazivPriloga) => nazivFajlaPriloga(vrsta, mejl.invoiceNumber),
    pregledRaspored,
    pregledProdaja,
    pregledNijeSpreman,
  };

  return (
    <div className="appShell" data-theme={tema === "sistem" ? undefined : tema}>
      <TemaProvider initialTema={tema}>
        <OdobriDesktop {...zajednicko} />
        <OdobriTelefon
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
