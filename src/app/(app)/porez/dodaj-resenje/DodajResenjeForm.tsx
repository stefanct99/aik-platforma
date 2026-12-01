// Dodaj rešenje Poreske uprave (Korak 10e-1 upload -> 10e-2 AI čitanje -> 10e-3 provera, frejm
// Rez2/PhRez2 -> Rez3/PhRez3 -> Rez4c/PhRez4c) - BEZ poređenja PIB-a (10e-4). "use client": prevlačenje
// fajla, biranje fajla, kopiranje adrese i potvrda su interaktivni.
//
// Otpremanje i AI čitanje idu u JEDNOM zahtevu na server (nema još infrastrukture za posao u pozadini) -
// zato se, dok zahtev traje, prikazuje SAMO jedan od tri lažna koraka napretka koje frejm Rez3 crta
// (zadatak: "prikaži samo onaj tekst koji odgovara onome što se stvarno radi") - "Čitam iznose poreza i
// doprinosa" (tačan tekst iz frejma Rez3). Kad čitanje uspe, ekran ODMAH prelazi na proveru (Rez4c) - 10e-2
// je imao privremenu poruku "Provera stiže u sledećem koraku", OVDE je ta provera stvarno izgrađena.
//
// Rez4c/PhRez4c crtaju LEVU kolonu (stilizovan dokument sa sivim trakama teksta i 4 numerisane oznake
// koje pokazuju odakle je uzet svaki iznos) - u 10e-3 je ta kolona bila izostavljena (odložena odluka),
// OVDE (Korak 10e-6) je izgrađena: DokumentPanel (ispod). Trake/razmaci su ČISTA dekoracija (frejm:
// "NE pravi sadržaj fajla, ne renderuj PDF ni sliku") - širine/redosled su literalno iz frejma (dva
// ODVOJENA niza, desktop i telefon - PhRez4c crta DRUGAČIJI, prostiji redosled trake, ne samo skraćen
// desktop niz), DVA puna bloka (.dokKartica/.dokKarticaKratka) se biraju CSS-om po širini ekrana (isti
// obrazac kao .tekstPuno/.tekstKratko, ovde na ceo blok). Oznake 1-4 i njihove skraćene nazive ("Porez na
// prihod"/"Nezaposlenost" - KRAĆE od STAVKE_RESENJA.naziv koje koristi desna lista) i iznose vuku isti
// parsedResult kao desna lista (DokRed, deljen između oba bloka). Ime fajla i opisna rečenica "Označio
// sam na rešenju odakle sam uzeo svaki iznos." su vraćeni (bili izostavljeni u 10e-3 iz istog razloga).
// Olovka pored svakog reda desne liste (ista destinacija kao "Ispravi iznose") je takođe vraćena.
//
// Svaka greška (loš tip/veličina FAJLA iz 10e-1, neuspelo ČITANJE iz 10e-2, ili neuspela POTVRDA iz 10e-3)
// prikazuje se NA ISTOM mestu kao u 10e-1/10e-2 (kratka poruka ispod zone za prevlačenje) KADA se vraća na
// stanje otpremanja - potvrda (Rez4c) ima SVOJU grešku na istom mestu gde i dugme (nema zone za
// prevlačenje u tom stanju). Ovo NIJE u nijednom frejmu - navedeno u izveštaju kao odluka.
"use client";

import { useRef, useState, type DragEvent } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Mrvice } from "@/components/ui/Mrvice";
import { IkonaUcitavanje } from "@/components/auth-shell/auth-icons";
import {
  IkonaFajl,
  IkonaKopiraj,
  IkonaKvacica,
  IkonaOlovka,
  IkonaUpload,
  IkonaUpozorenje,
} from "@/components/ui/icons";
import dugmeStyles from "@/components/ui/Button.module.css";
import { formatNovacPuno } from "@/lib/money";
import { formatirajRacunPrimaoca } from "@/lib/racun-primaoca";
import { STAVKE_RESENJA, type VrstaStavke } from "@/lib/porez-resenje";
import type { ProcitanoResenje, StavkaCitanja } from "@/lib/resenje-citanje";
import type { StanjeDodajResenje, StanjePrikazaResenja } from "@/lib/resenje-potvrda-db";
import { otpremiResenjeAction, potvrdiResenjeAction, zatvoriPogresnuFirmuAction } from "./actions";
import { KakoDoResenjaModal } from "./KakoDoResenjaModal";
import { grupaKojaFali, grupaStavke, tekstCekaSeFajl, tekstCekaSeStavka, tekstDugmetaOtpremi } from "./prikaz-spojenog";
import styles from "./DodajResenjeForm.module.css";

// Isti obrazac kao PorezPregled.tsx (dugmeLinkKlase) - Button.module.css klase su pisane za <button>
// (nema podvlačenja po podrazumevanom ponašanju pregledača), ovde idu na <Link> (next/link).
function dugmeLinkKlase(varijanta: "primarno" | "sekundarno"): string {
  return `${dugmeStyles.dugme} ${dugmeStyles[varijanta]} ${styles.dugmeLink}`;
}

export type Pregled = {
  uploadId: string;
  fileName: string;
  uploadi: { id: string; fileName: string }[];
  stanjePrikaza: StanjePrikazaResenja;
  parsedResult: ProcitanoResenje;
  svePotpuno: boolean;
  vecPostojiZaGodinu: boolean;
};

type Stanje =
  | { tip: "prazno" }
  | { tip: "greska"; poruka: string }
  | { tip: "ucitavanje"; naziv: string; velicinaBajtova: number }
  | { tip: "provera"; pregled: Pregled }
  | { tip: "pogresna_firma"; uploadId: string; pibNaResenju: string; pibFirme: string };

function stanjeOd(pocetnoStanje: StanjeDodajResenje | null): Stanje {
  if (!pocetnoStanje) return { tip: "prazno" };
  if (pocetnoStanje.tip === "provera") return { tip: "provera", pregled: pocetnoStanje.pregled };
  return {
    tip: "pogresna_firma",
    uploadId: pocetnoStanje.uploadId,
    pibNaResenju: pocetnoStanje.pibNaResenju,
    pibFirme: pocetnoStanje.pibFirme,
  };
}

// Isti stil kao formatNovacPuno/formatNovacKompaktno (money.ts) za zarez kao decimalni separator - ovde
// nema potrebe za punom tačnošću valute, samo čitljiva veličina fajla ("412 KB", "1,3 MB").
function formatVelicinu(bajtova: number): string {
  const kb = bajtova / 1024;
  if (kb < 1024) return `${Math.max(1, Math.round(kb))} KB`;
  return `${(kb / 1024).toFixed(1).replace(".", ",")} MB`;
}

// Isti format kao formatNovacPuno (money.ts), ali BEZ simbola valute - levi panel (DokRed) prikazuje samo
// broj (frejm Rez4c/PhRez4c: "4.950,00", ne "4.950,00 din").
function formatBrojPuno(iznosUNajmanjojJedinici: number): string {
  return (iznosUNajmanjojJedinici / 100).toLocaleString("sr-RS", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

// Levi panel (DokRed) koristi KRAĆE nazive od STAVKE_RESENJA.naziv (desna lista) - potvrđeno direktno iz
// frejma (Rez4c/PhRez4c): "Porez na prihod" (ne "...od samostalne delatnosti"), "Nezaposlenost" (ne
// "Osiguranje za slučaj nezaposlenosti"); "PIO za radni staž"/"Zdravstveno osiguranje" su ista u oba.
const DOK_NAZIVI: Record<VrstaStavke, string> = {
  porez: "Porez na prihod",
  pio: "PIO za radni staž",
  zdravstveno: "Zdravstveno osiguranje",
  nezaposlenost: "Nezaposlenost",
};

function KopirajAdresuDugme({ adresa }: { adresa: string }) {
  const [kopirano, setKopirano] = useState(false);
  function kopiraj() {
    navigator.clipboard
      .writeText(adresa)
      .then(() => {
        setKopirano(true);
        setTimeout(() => setKopirano(false), 1800);
      })
      .catch(() => {});
  }
  return (
    <button type="button" className={styles.kopirajAdresaDugme} onClick={kopiraj}>
      {kopirano ? <IkonaKvacica size={16} /> : <IkonaKopiraj size={16} />}
      Kopiraj adresu
    </button>
  );
}

// Polje koje nedostaje ili ne prolazi validaciju (null) - isti vizuelni jezik kao postojeća greška u ovoj
// aplikaciji (IkonaUpozorenje + --color-danger, DodajResenjeForm.module.css .greska), zadatak tačka 2.
function ProveriRucno() {
  return (
    <span className={styles.proveriRucno}>
      <IkonaUpozorenje size={14} />
      Proveri ručno
    </span>
  );
}

function RedStavke({
  broj,
  naziv,
  stavka,
  uploadId,
  cekaSeTekst,
}: {
  broj: number;
  naziv: string;
  stavka: StavkaCitanja;
  uploadId: string;
  /** Korak 10e-7d: cela grupa ove stavke u potpunosti nedostaje - "Čeka rešenje o ..." umesto
   * naziva/računa, "—" umesto iznosa (zadatak tačka 1), isprekidan bedž. */
  cekaSeTekst?: string;
}) {
  const racunFormatiran = stavka.racunPrimaoca ? formatirajRacunPrimaoca(stavka.racunPrimaoca) : null;
  return (
    <div className={styles.redPregleda}>
      <span className={cekaSeTekst ? styles.bedzBrojCekaSe : styles.bedzBroj}>{broj}</span>
      <div className={styles.redPregledaSredina}>
        {cekaSeTekst ? (
          <span className={styles.tekstCekaSe}>{cekaSeTekst}</span>
        ) : (
          <>
            <span>{naziv}</span>
            {/* Desktop: račun i poziv zajedno; telefon: SAMO račun (zadatak tačka 1). Isti CSS-samo
                obrazac (.tekstPuno/.tekstKratko) kao Rez2/Rez3, ovde na ceo red (ne na pojedinačne reči). */}
            {racunFormatiran !== null && stavka.pozivNaBroj !== null ? (
              <>
                <span className={`${styles.kontaktPomoc} ${styles.tekstPuno}`}>
                  {racunFormatiran} · {stavka.pozivNaBroj}
                </span>
                <span className={`${styles.kontaktPomoc} ${styles.tekstKratko}`}>{racunFormatiran}</span>
              </>
            ) : (
              <ProveriRucno />
            )}
          </>
        )}
      </div>
      {/* Iznos i olovka su u ZAJEDNIČKOM omotaču (desktop: red, telefon: kolona desno - frejm
          Rez4c/PhRez4c, zadatak tačka 2) - olovka vodi na isto mesto kao "Ispravi iznose". */}
      <div className={styles.redPregledaDesno}>
        <span className={styles.redPregledaIznos}>
          {cekaSeTekst ? (
            "—"
          ) : stavka.mesecniIznosPara !== null ? (
            `${formatNovacPuno(stavka.mesecniIznosPara, "RSD")}`
          ) : (
            <ProveriRucno />
          )}
        </span>
        <Link
          href={`/porez/unos?uploadId=${encodeURIComponent(uploadId)}`}
          className={styles.redOlovka}
          aria-label={`Ispravi: ${naziv}`}
        >
          <IkonaOlovka size={16} />
        </Link>
      </div>
    </div>
  );
}

// Levi panel (Korak 10e-6, frejm Rez4c/PhRez4c) - jedan red "dokumenta" (oznaka 1-4 + skraćen naziv +
// iznos bez valute), deljen između .dokKartica (desktop) i .dokKarticaKratka (telefon) jer je sam red
// identičan u oba - razlikuju se samo trake/razmaci oko njega (vidi DokumentPanel).
function DokRed({
  broj,
  naziv,
  stavka,
  cekaSe,
}: {
  broj: number;
  naziv: string;
  stavka: StavkaCitanja;
  /** Korak 10e-7d: cela grupa ove stavke u potpunosti nedostaje - isprekidan bedž, "čeka se" umesto
   * iznosa (zadatak tačka 1). */
  cekaSe?: boolean;
}) {
  return (
    <div className={styles.dokRed}>
      <span className={cekaSe ? styles.dokBedzCekaSe : styles.dokBedz}>{broj}</span>
      <span className={styles.dokRedNaziv}>{naziv}</span>
      <span className={cekaSe ? styles.dokRedCekaSe : styles.dokRedIznos}>
        {cekaSe ? (
          "čeka se"
        ) : stavka.mesecniIznosPara !== null ? (
          formatBrojPuno(stavka.mesecniIznosPara)
        ) : (
          <ProveriRucno />
        )}
      </span>
    </div>
  );
}

// Leva kartica - lista imena otpremljenih fajlova (Korak 10e-7d, zadatak tačka 1/2) - jedan red po
// pročitanom fajlu, PLUS jedan isprekidan red "Rešenje o .../: čeka se" ako tačno jedna grupa fali.
// Zamenjuje raniji .dokNazivFajla (jedno ime fajla) - sa jednim fajlom izgleda identično (jedan red).
function ListaFajlova({ pregled }: { pregled: Pregled }) {
  const grupa = grupaKojaFali(pregled.stanjePrikaza);
  return (
    <div className={styles.listaFajlova}>
      {pregled.uploadi.map((upload) => (
        <div key={upload.id} className={styles.redFajla}>
          <IkonaFajl size={18} />
          {upload.fileName}
        </div>
      ))}
      {grupa && <div className={styles.redFajlaCekaSe}>{tekstCekaSeFajl(grupa)}</div>}
    </div>
  );
}

// Stilizovan dokument sa sivim trakama teksta i 4 numerisane oznake (Korak 10e-6, frejm Rez4c/PhRez4c) -
// NE pravi sadržaj fajla (zadatak), trake su čista dekoracija, širine/redosled su literalno iz frejma.
// PhRez4c crta DRUGAČIJI (prostiji) redosled trake nego Rez4c, ne samo skraćen desktop niz - zato su DVA
// odvojena, puna bloka (.dokKartica/.dokKarticaKratka), birana CSS-om po širini ekrana.
function DokumentPanel({ pregled }: { pregled: Pregled }) {
  const { parsedResult } = pregled;
  const grupaKojaFalis = grupaKojaFali(pregled.stanjePrikaza);
  const redovi = STAVKE_RESENJA.map((s, i) => (
    <DokRed
      key={s.vrsta}
      broj={i + 1}
      naziv={DOK_NAZIVI[s.vrsta]}
      stavka={parsedResult.stavke[s.vrsta]}
      cekaSe={grupaKojaFalis !== null && grupaStavke(s.vrsta) === grupaKojaFalis}
    />
  ));
  return (
    <div className={styles.dokKolona}>
      <ListaFajlova pregled={pregled} />
      <div className={styles.dokKartica}>
        <span className={styles.dokTrakaNaslov} style={{ width: "45%" }} />
        <span className={styles.dokTraka} style={{ width: "90%" }} />
        <span className={styles.dokTraka} style={{ width: "78%" }} />
        <span className={styles.dokTraka} style={{ width: "84%" }} />
        <div className={styles.dokRazmak} />
        {redovi[0]}
        <span className={styles.dokTraka} style={{ width: "70%" }} />
        <span className={styles.dokTraka} style={{ width: "88%" }} />
        {redovi[1]}
        {redovi[2]}
        <span className={styles.dokTraka} style={{ width: "82%" }} />
        <span className={styles.dokTraka} style={{ width: "60%" }} />
        {redovi[3]}
        <div className={styles.dokRazmak} />
        <span className={styles.dokTraka} style={{ width: "90%" }} />
        <span className={styles.dokTraka} style={{ width: "76%" }} />
        <span className={styles.dokTraka} style={{ width: "55%" }} />
      </div>
      <div className={styles.dokKarticaKratka}>
        <span className={styles.dokTraka} style={{ width: "45%" }} />
        <span className={styles.dokTraka} style={{ width: "88%" }} />
        {redovi[0]}
        {redovi[1]}
        {redovi[2]}
        <span className={styles.dokTraka} style={{ width: "70%" }} />
        {redovi[3]}
        <span className={styles.dokTraka} style={{ width: "80%" }} />
      </div>
    </div>
  );
}

function EkranProvere({ pregled, onOtpremiDrugo }: { pregled: Pregled; onOtpremiDrugo: () => void }) {
  const { parsedResult } = pregled;
  const [greska, setGreska] = useState<string | null>(null);
  const [uToku, setUToku] = useState(false);

  const ukupnoPara = STAVKE_RESENJA.every((s) => parsedResult.stavke[s.vrsta].mesecniIznosPara !== null)
    ? STAVKE_RESENJA.reduce((zbir, s) => zbir + (parsedResult.stavke[s.vrsta].mesecniIznosPara ?? 0), 0)
    : null;
  // Korak 10e-7d: TAČNO jedna grupa u potpunosti nedostaje (druga je potpuno valjana) - null za "potpuno"
  // i za svaki drugi (mešoviti) slučaj nepotpunosti, koji ostaje na generičkom ponašanju od ranije.
  const grupa = grupaKojaFali(pregled.stanjePrikaza);

  async function potvrdi() {
    setUToku(true);
    setGreska(null);
    const rezultat = await potvrdiResenjeAction(pregled.uploadId);
    // Uspeh preusmerava (redirect baca unutar akcije) - ovaj kod se tada ne izvršava.
    if (!rezultat.ok) {
      setGreska(rezultat.razlog);
      setUToku(false);
    }
  }

  return (
    <div className={styles.sadrzaj}>
      <Mrvice stavke={[{ naziv: "Porez i rokovi", href: "/porez" }, { naziv: "Proveri rešenje" }]} />
      <div className={styles.zaglavlje}>
        <h1 className={styles.naslov}>Proveri šta sam pročitao</h1>
        <p className={styles.opis}>
          Označio sam na rešenju odakle sam uzeo svaki iznos. Ako se nešto ne poklapa, ispravi pre čuvanja.
        </p>
      </div>

      <div className={styles.proveraKolone}>
        <DokumentPanel pregled={pregled} />

        <div className={styles.pregledKartica}>
          <div className={styles.pregledZaglavlje}>
            <span className={styles.pregledNaslov}>Šta sam pročitao</span>
            {pregled.svePotpuno ? (
              <span className={styles.piluSveProsle}>
                <IkonaKvacica size={12} />
                Sve provere prošle
              </span>
            ) : (
              grupa && <Badge varijanta="upozorenje">Fali jedno rešenje</Badge>
            )}
          </div>
          <div>
            {STAVKE_RESENJA.map((s, i) => (
              <RedStavke
                key={s.vrsta}
                broj={i + 1}
                naziv={s.naziv}
                stavka={parsedResult.stavke[s.vrsta]}
                uploadId={pregled.uploadId}
                cekaSeTekst={grupa && grupaStavke(s.vrsta) === grupa ? tekstCekaSeStavka(grupa) : undefined}
              />
            ))}
          </div>
          <div className={styles.ukupnoKartica}>
            <span className={styles.ukupnoLabela}>Ukupno mesečno</span>
            <span className={styles.ukupnoIznos}>
              {ukupnoPara !== null ? (
                formatNovacPuno(ukupnoPara, "RSD")
              ) : grupa ? (
                <span className={styles.cekaSeUkupno}>čeka se</span>
              ) : (
                <ProveriRucno />
              )}
            </span>
          </div>

          {/* Upozorenje o zameni (DODATAK koji frejm nema, zadatak tačka 5) - samo tekst, bez novog elementa. */}
          {pregled.vecPostojiZaGodinu && (
            <p className={styles.upozorenjeZamena}>
              Već imaš rešenje za {parsedResult.godina}. Ako sačuvaš, iznosi za tu godinu se zamenjuju.
              Plaćeni meseci ostaju.
            </p>
          )}

          {greska && (
            <span className={styles.greska}>
              <IkonaUpozorenje size={16} />
              {greska}
            </span>
          )}

          <div className={styles.dugmadPregled}>
            {pregled.svePotpuno ? (
              <Button type="button" varijanta="primarno" disabled={uToku} onClick={() => void potvrdi()}>
                {uToku ? "Čuvam..." : "Sve je tačno, sačuvaj"}
              </Button>
            ) : (
              grupa && (
                <Button type="button" varijanta="primarno" onClick={onOtpremiDrugo}>
                  <IkonaUpload size={16} />
                  {tekstDugmetaOtpremi(grupa)}
                </Button>
              )
            )}
            <Link
              href={`/porez/unos?uploadId=${encodeURIComponent(pregled.uploadId)}`}
              className={dugmeLinkKlase(pregled.svePotpuno || grupa ? "sekundarno" : "primarno")}
            >
              Ispravi iznose
            </Link>
          </div>
          {/* Napomena (zadatak tačka 1) - SAMO kad fali tačno jedna grupa, isto mesto kao ostale pomoćne
              rečenice ispod dugmadi. */}
          {grupa && <p className={styles.napomenaCuvanje}>Čuvanje se nudi kad su sva četiri iznosa tu.</p>}
        </div>
      </div>
    </div>
  );
}

// Ovo rešenje nije za tvoju firmu (Korak 10e-4, Rez5/PhRez5) - PIB se NE poklapa sa PIB-om firme. Fajl i
// pročitane vrednosti su VEĆ obrisani (resenje-citanje-db.ts, odmah posle čitanja) - ostaju samo dva PIB-a
// za prikaz. Isti gabarit kao .dropzona/.fajlKartica (leva kolona, .red), isto mesto u layoutu.
function EkranPogresnaFirma({
  uploadId,
  pibNaResenju,
  pibFirme,
  onZatvoreno,
}: {
  uploadId: string;
  pibNaResenju: string;
  pibFirme: string;
  onZatvoreno: () => void;
}) {
  const [uToku, setUToku] = useState(false);

  async function ucitajDrugo() {
    setUToku(true);
    await zatvoriPogresnuFirmuAction(uploadId);
    onZatvoreno();
  }

  return (
    <div className={styles.pogresnaFirmaKartica}>
      <h2 className={styles.pogresnaFirmaNaslov}>
        <IkonaUpozorenje size={28} />
        Ovo rešenje nije za tvoju firmu
      </h2>
      <p className={styles.pogresnaFirmaOpis}>
        PIB na rešenju se ne poklapa sa PIB-om firme koju si uneo. Zbog toga ga nisam upisao.
      </p>
      <div className={styles.pibTabela}>
        <div className={styles.pibRed}>
          <span className={styles.pibLabela}>PIB na rešenju</span>
          <span className={styles.pibPogresan}>{pibNaResenju}</span>
        </div>
        <div className={styles.pibRed}>
          <span className={styles.pibLabela}>PIB tvoje firme</span>
          <span>{pibFirme}</span>
        </div>
      </div>
      <div className={styles.dugmadPregled}>
        <Button type="button" varijanta="primarno" disabled={uToku} onClick={() => void ucitajDrugo()}>
          <IkonaUpload size={16} />
          Učitaj drugo rešenje
        </Button>
        {/* "Proveri podatke firme" - PIB firme se menja na /podesavanja/profil-i-firma (jedini ekran sa
            poljem "PIB", ProfilFirmaForm.tsx) - videti izveštaj. */}
        <Link href="/podesavanja/profil-i-firma" className={dugmeLinkKlase("sekundarno")}>
          Proveri podatke firme
        </Link>
      </div>
    </div>
  );
}

export function DodajResenjeForm({
  adresaZaPrijem,
  pocetnoStanje,
}: {
  adresaZaPrijem: string;
  pocetnoStanje: StanjeDodajResenje | null;
}) {
  const [stanje, setStanje] = useState<Stanje>(() => stanjeOd(pocetnoStanje));
  const [prevlaci, setPrevlaci] = useState(false);
  const [prikaziKakoDo, setPrikaziKakoDo] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function posaljiFajl(fajl: File) {
    setStanje({ tip: "ucitavanje", naziv: fajl.name, velicinaBajtova: fajl.size });
    const formData = new FormData();
    formData.set("fajl", fajl);
    const rezultat = await otpremiResenjeAction(formData);
    if (rezultat.tip === "procitano") {
      setStanje({
        tip: "provera",
        pregled: {
          uploadId: rezultat.uploadId,
          fileName: rezultat.fileName,
          uploadi: rezultat.uploadi,
          stanjePrikaza: rezultat.stanjePrikaza,
          parsedResult: rezultat.parsedResult,
          svePotpuno: rezultat.svePotpuno,
          vecPostojiZaGodinu: rezultat.vecPostojiZaGodinu,
        },
      });
    } else if (rezultat.tip === "pogresna_firma") {
      setStanje({
        tip: "pogresna_firma",
        uploadId: rezultat.uploadId,
        pibNaResenju: rezultat.pibNaResenju,
        pibFirme: rezultat.pibFirme,
      });
    } else {
      setStanje({ tip: "greska", poruka: rezultat.razlog });
    }
  }

  function onBiranjeFajla(e: React.ChangeEvent<HTMLInputElement>) {
    const fajl = e.target.files?.[0];
    e.target.value = ""; // isti princip kao referenca/prototip (handleFile) - omogućava ponovno biranje istog fajla
    if (fajl) void posaljiFajl(fajl);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setPrevlaci(false);
    const fajl = e.dataTransfer.files?.[0];
    if (fajl) void posaljiFajl(fajl);
  }

  if (stanje.tip === "provera") {
    // Korak 10e-7d: "Otpremi rešenje o ..." vraća SAMO klijentsko stanje na zonu za prevlačenje - već
    // pročitano rešenje ostaje na čekanju na serveru (status "procitano", spaja ga spojiNepotvrdjeneUploade
    // kad stigne drugo). Ako korisnik osveži stranicu PRE otpremanja drugog fajla, SSR i dalje vraća ovaj
    // isti ekran provere (server ne zna za ovaj klik) - navedeno u izveštaju kao poznato ograničenje.
    return <EkranProvere pregled={stanje.pregled} onOtpremiDrugo={() => setStanje({ tip: "prazno" })} />;
  }

  const prikazujeZonu = stanje.tip === "prazno" || stanje.tip === "greska";

  return (
    <div className={styles.sadrzaj}>
      <Mrvice stavke={[{ naziv: "Porez i rokovi", href: "/porez" }, { naziv: "Dodaj rešenje" }]} />
      <div className={styles.zaglavlje}>
        <h1 className={styles.naslov}>Dodaj rešenje Poreske uprave</h1>
        <p className={styles.opis}>
          Iz rešenja čitam porez, doprinose, račune i poziv na broj. Ti samo proveriš da li je sve tačno.
        </p>
      </div>

      <div className={styles.red}>
        {stanje.tip === "pogresna_firma" ? (
          <EkranPogresnaFirma
            uploadId={stanje.uploadId}
            pibNaResenju={stanje.pibNaResenju}
            pibFirme={stanje.pibFirme}
            onZatvoreno={() => setStanje({ tip: "prazno" })}
          />
        ) : prikazujeZonu ? (
          <div
            className={`${styles.dropzona} ${prevlaci ? styles.dropzonaAktivna : ""}`}
            onDrop={onDrop}
            onDragOver={(e) => {
              e.preventDefault();
              setPrevlaci(true);
            }}
            onDragLeave={() => setPrevlaci(false)}
          >
            <span className={styles.dropzonaIkona}>
              <IkonaUpload size={26} />
            </span>
            <span className={styles.dropzonaNaslov}>
              <span className={styles.tekstPuno}>Prevuci rešenje ovde</span>
              <span className={styles.tekstKratko}>Dodaj rešenje</span>
            </span>
            <span className={styles.dropzonaPomoc}>PDF ili slika (do 20 MB)</span>
            <Button type="button" className={styles.dugmeIzaberiFajl} onClick={() => inputRef.current?.click()}>
              <span className={styles.tekstPuno}>Izaberi fajl sa računara</span>
              <span className={styles.tekstKratko}>Izaberi fajl</span>
            </Button>
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              className={styles.skrivenInput}
              onChange={onBiranjeFajla}
            />
            {stanje.tip === "greska" && (
              <span className={styles.greska}>
                <IkonaUpozorenje size={16} />
                {stanje.poruka}
              </span>
            )}
          </div>
        ) : (
          <div className={styles.fajlKartica}>
            <div className={styles.fajlRed}>
              <span className={styles.fajlIkona}>
                <IkonaFajl size={22} />
              </span>
              <div className={styles.fajlInfo}>
                <span className={styles.fajlNaziv}>{stanje.naziv}</span>
                <span className={styles.fajlVelicina}>{formatVelicinu(stanje.velicinaBajtova)}</span>
              </div>
            </div>
            <span className={styles.fajlPoruka}>
              <IkonaUcitavanje size={20} className={styles.spiner} />
              Čitam iznose poreza i doprinosa...
            </span>
          </div>
        )}

        {/* Telefon nema desnu pomoćnu karticu na Rez5 (zadatak tačka - "Telefon nema desnu pomoćnu
            karticu") - za razliku od Rez2/Rez3 gde ova kartica OSTAJE na telefonu (samo pojednostavljena).
            Zato SAMO ovde dodatna klasa sakriva celu karticu do 767px. */}
        <div
          className={`${styles.mejlKartica} ${stanje.tip === "pogresna_firma" ? styles.mejlKarticaSakrivenaNaTelefonu : ""}`}
        >
          <span className={styles.kartaNaslov}>Ili prosledi mejlom</span>
          <span className={styles.kartaOpis}>
            Prosledi mejl sa rešenjem u prilogu na svoju adresu za prijem, a ja ga pročitam.
          </span>
          <div className={styles.mejlAdresaBox}>
            <span className={styles.mejlAdresaTekst}>{adresaZaPrijem}</span>
            <KopirajAdresuDugme adresa={adresaZaPrijem} />
          </div>
          {/* Razdelnik i naslov "Nemaš rešenje pri ruci?" postoje SAMO na desktopu (frejm PhRez2 ide
              direktno sa kutije adrese na linkove, bez ijednog od ova dva) - CSS sakriva oboje do 767px. */}
          <div className={styles.razdelnik} />
          <span className={`${styles.kartaNaslov} ${styles.nemasResenjeNaslov}`}>
            Nemaš rešenje pri ruci?
          </span>
          <div className={styles.linkoviKolona}>
            {/* "Kako do rešenja" je bio neaktivan tekst od Koraka 10e-1 (frejm Rez2 ne pokazuje šta se
                dešava na klik) - Korak 10e-5a otvara modal sa uputstvom (tekst dobijen direktno od
                korisnika, ne frejm). Isti izgled kao pre (.link), samo <button> umesto <a href="#">. */}
            <button
              type="button"
              className={`${styles.link} ${styles.linkDugme}`}
              onClick={() => setPrikaziKakoDo(true)}
            >
              Kako do rešenja
            </button>
            <a href="/porez/unos" className={styles.link}>
              Unesi iznose ručno
            </a>
          </div>
        </div>
      </div>
      {prikaziKakoDo && <KakoDoResenjaModal onClose={() => setPrikaziKakoDo(false)} />}
    </div>
  );
}
