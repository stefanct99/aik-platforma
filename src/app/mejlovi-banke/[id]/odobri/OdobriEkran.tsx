// Mejlovi banke, Korak "Mejlovi banke 4"/9i-2 ("Odobri i pošalji banci", Mb4/Mb24-26/PhMb4/PhMb24-26) -
// klijentski omotač koji drži SVE stanje forme (adresa/naslov/poruka/kopijaMeni/aktivni tab/fx izbor) na
// jednom mestu i prosleđuje ga i Desktop i Telefon grani (OBE su uvek u DOM-u, prelom na 1280px preko
// CSS-a, isti obrazac kao MejloviBankeEkran.tsx) - da se stanje ne izgubi/udvostruči ako se prozor
// promeni širinu tačno na granici. Ovde je i appShell/TemaProvider omotač (standalone ruta, van (app)
// grupe - isti princip kao PosaljiPonovoClient.tsx).
"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { TemaProvider } from "@/components/app-shell/TemaContext";
import type { Tema } from "@/lib/theme";
import type { ObavestenjeZaPrikaz } from "@/components/app-shell/Zvonce";
import { odobriISaljiAction } from "@/app/(app)/mejlovi-banke/actions";
import {
  izracunajFxProdatoAmountIzIzbora,
  izracunajPrilozi,
  nazivFajlaPriloga,
  podrazumevanaPoruka,
  podrazumevaniNaslov,
  validirajIznosProdaje,
  type FxIzbor,
  type GreskeForme,
  type NazivPriloga,
} from "@/lib/mejl-banke-odobri";
import { formatNovacPunoKod } from "@/lib/money";
import { izracunajProdajuDeviza, type NalogZaProdajuDevizaPodaci } from "@/lib/mejl-banke-dokumenti";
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
  // Korak 9i-2 ("Šta radimo sa devizama?", Mb24-26/PhMb24-26) - izbor je UVEK korisnikov, "proknjizi" je
  // podrazumevano (zadatak tačka 1). fxIznosUnos je tekstualni unos za "prodaj_deo" ("Iznos koji
  // prodajem"), fxIznosGreska se postavlja TEK pri pokušaju slanja (ne dok korisnik kuca).
  fxIzbor: FxIzbor;
  onFxIzbor: (v: FxIzbor) => void;
  fxIznosUnos: string;
  onFxIznosUnos: (v: string) => void;
  fxIznosGreska: string | null;
  ostajeTekst: string | null;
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
  const jeDinarski = mejl.currency === "RSD";

  // "Šta radimo sa devizama?" (Mb24-26/PhMb24-26, zadatak tačka 1) - UVEK "proknjizi" na početku, nikad
  // uslovljeno ničim (ni fxMode, ni prethodnim mejlovima). Dinarski priliv nema ovaj izbor uopšte (polje se
  // ni ne prikazuje na ekranu, isto kao partijaKnjizenja ispod za devizni).
  const [fxIzbor, setFxIzbor] = useState<FxIzbor>("proknjizi");
  const [fxIznosUnos, setFxIznosUnos] = useState("");
  const [fxIznosGreska, setFxIznosGreska] = useState<string | null>(null);
  const posaljiZahtev = !jeDinarski && fxIzbor !== "proknjizi";

  const fxIznosDeoPara = fxIzbor === "prodaj_deo" ? parsirajSrpskiBroj(fxIznosUnos) : null;
  const fxIznosDeoParaCeo = fxIznosDeoPara != null ? Math.round(fxIznosDeoPara * 100) : null;
  const fxProdatoAmount = izracunajFxProdatoAmountIzIzbora(fxIzbor, mejl.amount, fxIznosDeoParaCeo);

  function izracunajPodrazumevanuPoruku(saljiZahtev: boolean) {
    return podrazumevanaPoruka({
      amount: mejl.amount,
      currency: mejl.currency,
      posiljalac: mejl.posiljalac,
      invoiceNumber: mejl.invoiceNumber,
      ownerName,
      posaljiZahtev: saljiZahtev,
    });
  }
  // Poruka (zadatak tačka 1: "poruka u mejlu se menja u skladu sa [izborom]") - podrazumevana vrednost prati
  // posaljiZahtev DOK korisnik ručno ne izmeni tekst (poređenje sa POSLEDNJIM auto-generisanim tekstom, ne
  // sa "bilo kojim mogućim" tekstom) - posle toga ostaje njegova verzija, isto kao i svako drugo polje.
  // Ažurira se DIREKTNO u fxIzborKlik ispod (ne preko efekta koji prati posaljiZahtev - React-ove huk
  // provere traže da se ovakva "odgovor na klik" logika piše u samom hendleru, ne u efektu).
  const [poruka, setPoruka] = useState(() => izracunajPodrazumevanuPoruku(posaljiZahtev));
  const poslednjiDefaultRef = useRef(poruka);

  // Podrazumevano štriklirano (zadatak - Mb4/Mb12/PhMb4/PhMb12 frejmovi je prikazuju štrikliranu).
  const [kopijaMeni, setKopijaMeni] = useState(true);
  // Partija knjiženja (Korak 8g, zadatak tačka 2) - OBAVEZNA samo za dinarski priliv, unosi se ovde (nema
  // drugog izvora). Pregled pre slanja (desni papir) se preračunava ispod dok korisnik kuca, da uvek
  // prikazuje TAČNU verziju koja će biti poslata (zadatak tačka 3).
  const [partijaKnjizenja, setPartijaKnjizenja] = useState("");
  const [greske, setGreske] = useState<GreskeForme>({});
  const [opstaGreska, setOpstaGreska] = useState<string | null>(null);
  const [uToku, setUToku] = useState(false);

  const prilozi = useMemo(
    () => izracunajPrilozi({ invoiceNumber: mejl.invoiceNumber, jeDinarski, posaljiZahtev }),
    [mejl.invoiceNumber, jeDinarski, posaljiZahtev],
  );

  // Tab aktivan u pregledu (Mb25/26 okvir: biranje prodaje AUTOMATSKI prebacuje pregled na "Zahtev") - ne
  // reaguje na aktivniTab samo (korisnik i dalje može ručno da prebacuje tabove dok je prodaja aktivna).
  // Ažurira se DIREKTNO u fxIzborKlik ispod, zajedno sa porukom (isti razlog kao iznad).
  const [aktivniTab, setAktivniTab] = useState<NazivPriloga>("raspored");

  function fxIzborKlik(izbor: FxIzbor) {
    setFxIzbor(izbor);
    const novoPosaljiZahtev = !jeDinarski && izbor !== "proknjizi";
    setAktivniTab((trenutni) => {
      if (novoPosaljiZahtev) return "prodaja";
      return trenutni === "prodaja" ? "raspored" : trenutni;
    });
    const noviDefault = izracunajPodrazumevanuPoruku(novoPosaljiZahtev);
    setPoruka((trenutna) => (trenutna === poslednjiDefaultRef.current ? noviDefault : trenutna));
    poslednjiDefaultRef.current = noviDefault;
  }

  const proracunProdaje =
    fxProdatoAmount != null && mejl.amount != null ? izracunajProdajuDeviza(mejl.amount, fxProdatoAmount) : null;

  // Pregled pravog popunjenog obrasca (Korak 8h/9i-2, zadatak tačka 1/3) - "raspored" zavisi od partije
  // knjiženja SAMO kod dinarskog priliva (devizni je nepromenjen posle učitavanja, pa se debounce ovde
  // svodi na JEDAN zahtev pri montiranju). "prodaja" (Zahtev) postoji samo kad je izabrana prodaja, i
  // njegov iznos prati fxProdatoAmount UŽIVO (Mb26 "Prodaj deo" - pregled se osvežava dok korisnik kuca).
  const pregledRaspored = usePregledObrascaBanke(id, "raspored", jeDinarski ? partijaKnjizenja : undefined);
  const jePronadjenaProdaja = prilozi.includes("prodaja");
  const pregledProdajaSirovo = usePregledObrascaBanke(
    id,
    "prodaja",
    undefined,
    jePronadjenaProdaja,
    fxProdatoAmount ?? undefined,
  );
  const pregledProdaja = jePronadjenaProdaja ? pregledProdajaSirovo : null;
  const pregledNijeSpreman =
    pregledRaspored.zastareo || pregledRaspored.greska != null || Boolean(pregledProdaja?.zastareo || pregledProdaja?.greska);

  function odloziKlik() {
    router.push(`/mejlovi-banke/${id}`);
  }

  async function odobriIPosaljiKlik() {
    setOpstaGreska(null);
    setFxIznosGreska(null);

    // Validacija "Iznos koji prodajem" (Mb26) - PRE poziva servera, isti stil kao validacija forme ispod
    // (validirajOdobrenje se poziva TAMO, ovo polje nije njen deo jer ne postoji za dinarski priliv).
    if (fxIzbor === "prodaj_deo") {
      if (fxIznosDeoParaCeo == null) {
        setFxIznosGreska("Upiši ispravan iznos.");
        return;
      }
      const greska = validirajIznosProdaje(fxIznosDeoParaCeo, mejl.amount);
      if (greska) {
        setFxIznosGreska(greska);
        return;
      }
    }

    setUToku(true);
    const fd = new FormData();
    fd.set("adresa", adresa);
    fd.set("naslov", naslov);
    fd.set("poruka", poruka);
    fd.set("kopijaMeni", kopijaMeni ? "1" : "0");
    fd.set("partijaKnjizenja", partijaKnjizenja);
    fd.set("fxIzbor", fxIzbor);
    if (fxIzbor === "prodaj_deo" && fxIznosDeoParaCeo != null) fd.set("fxIznosProdaje", String(fxIznosDeoParaCeo));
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
    fxIzbor,
    onFxIzbor: fxIzborKlik,
    fxIznosUnos,
    onFxIznosUnos: setFxIznosUnos,
    fxIznosGreska,
    ostajeTekst: mejl.currency && proracunProdaje ? formatNovacPunoKod(proracunProdaje.ostajeAmount, mejl.currency) : null,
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
