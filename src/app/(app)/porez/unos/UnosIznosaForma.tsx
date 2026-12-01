// Ručni unos rešenja Poreske uprave (Korak 10b-1, frejm Rez6b, desktop; Korak 10c-1 dodaje polja "Račun
// primaoca"/"Poziv na broj"). Ista komponenta se koristi za PRVI unos (initial.vrednosti sve prazne) i za
// IZMENU postojećeg rešenja za tekuću godinu (initial.vrednosti popunjene) - zadatak, pripremljeno i za
// buduću ispravku iz Rez4c (čitanje fajla, Korak 10e), koja će proslediti pročitane vrednosti kao initial
// na isti način.
//
// Dve preostale rečenice u "Šta se dešava kad sačuvaš" i dalje obećavaju nešto što aplikacija JOŠ NE RADI
// (zadatak: ne menjaj tekst, javi tačno koje) - prenete DOSLOVNO iz okvira/prototipa:
// - Korak 3 ("Podsećam te na rok"): "Uplate se pojavljuju na početnoj i u kalendaru, a pre roka dobiješ
//   podsetnik. Plaćaš QR kodom ili trajnim nalogom." - Početna/Kalendar/QR/trajni nalog ne postoje još.
// - Korak 4 ("Proveravam sa rešenjem"): "Čim dodaš rešenje, uporedim iznose i javim ako se ne
//   poklapaju." - poređenje sa novim rešenjem (PorNov) ne postoji još.
// Korak 2 ("Pripremam četiri uplate") je OVIM korakom usklađen sa stvarnim stanjem (korisnik SADA MOŽE da
// unese račun/poziv na broj - videti izveštaj Koraka 10c-1 za tačan stari/novi tekst).
"use client";

import { useActionState, useState, type JSX } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Mrvice } from "@/components/ui/Mrvice";
import { Polje } from "@/components/ui/Polje";
import { PageHeader } from "@/components/app-shell/PageHeader";
import {
  IkonaAktovka,
  IkonaNovcic,
  IkonaSat,
  IkonaSrce,
  IkonaUpozorenje,
} from "@/components/ui/icons";
import { formatNovacPuno } from "@/lib/money";
import { STAVKE_RESENJA, parsirajIznosRucnogUnosa, type VrstaStavke } from "@/lib/porez-resenje";
import { ukupnoMesecno } from "@/lib/porez-rokovi";
import { KakoDoResenjaModal } from "../dodaj-resenje/KakoDoResenjaModal";
import { sacuvajRucniUnosPoreskogResenjaAction, type UnosIznosaStanje } from "./actions";
import styles from "./UnosIznosaForma.module.css";

function imePoljaRacuna(vrsta: VrstaStavke) {
  return `${vrsta}_racun`;
}
function imePoljaPoziva(vrsta: VrstaStavke) {
  return `${vrsta}_poziv`;
}

const IKONICE: Record<VrstaStavke, (props: { size?: number }) => JSX.Element> = {
  porez: IkonaNovcic,
  pio: IkonaSat,
  zdravstveno: IkonaSrce,
  nezaposlenost: IkonaAktovka,
};

const KORACI = [
  {
    naslov: "Pamtim iznose",
    opis: "Čuvam ih kao tvoj mesečni obračun, označene kao nepotvrđene.",
  },
  {
    naslov: "Pripremam četiri uplate",
    opis: "Za svaku uplatu pripremam nalog. Račun primaoca i poziv na broj prepisuješ sa rešenja.",
  },
  {
    naslov: "Podsećam te na rok",
    opis: "Uplate se pojavljuju na početnoj i u kalendaru, a pre roka dobiješ podsetnik. Plaćaš QR kodom ili trajnim nalogom.",
  },
  {
    naslov: "Proveravam sa rešenjem",
    opis: "Čim dodaš rešenje, uporedim iznose i javim ako se ne poklapaju.",
  },
];

const POCETNO_STANJE: UnosIznosaStanje = { greske: {}, values: {} };

// Uživo prikazan zbir (pre čuvanja/validacije) - koristi ISTI parser kao čuvanje (porez-resenje.ts), ne
// sopstvenu, odvojenu regularnu logiku, da bi i srpski zapis ("4.950,00", mobilna popravka) i obična
// tačka/zarez davali isti zbir ovde i posle čuvanja. Nevažeća/nepotpuna vrednost se ovde tiho tretira kao
// 0 (samo prikaz, ne prava validacija - ta ostaje u akciji).
function brojUzLenjijuProveru(tekst: string | undefined): number {
  if (!tekst) return 0;
  const rezultat = parsirajIznosRucnogUnosa(tekst);
  return rezultat.ok ? rezultat.iznosPara / 100 : 0;
}

export function UnosIznosaForma({
  initial,
}: {
  initial: {
    vrednosti: Record<VrstaStavke, string>;
    racuni: Record<VrstaStavke, string>;
    pozivi: Record<VrstaStavke, string>;
    // Korak 10e-3 ("Ispravi iznose", Rez4c) - id uploada čije pročitane vrednosti su gore prepunjene
    // (ownership je VEĆ proveren na serveru, page.tsx). null za običan ručni unos (bez promene).
    uploadId?: string | null;
  };
}) {
  const router = useRouter();
  const [stanje, formAction, uToku] = useActionState<UnosIznosaStanje, FormData>(
    sacuvajRucniUnosPoreskogResenjaAction,
    POCETNO_STANJE,
  );
  // "vals" nosi i iznos (ključ = vrsta) i račun/poziv na broj (ključevi = imePoljaRacuna/imePoljaPoziva) -
  // isti državni objekat i isti onChange/greška obrazac za sva tri polja po stavci (Korak 10c-1).
  const [vals, setVals] = useState<Record<string, string>>(() => {
    const spojeno: Record<string, string> = { ...initial.vrednosti };
    for (const stavka of STAVKE_RESENJA) {
      spojeno[imePoljaRacuna(stavka.vrsta)] = initial.racuni[stavka.vrsta];
      spojeno[imePoljaPoziva(stavka.vrsta)] = initial.pozivi[stavka.vrsta];
    }
    return spojeno;
  });
  const [greske, setGreske] = useState<Partial<Record<string, string>>>({});
  // "Kako do rešenja" je bio neaktivan link (href="#", preventDefault) - isti prozor kao na
  // /porez/dodaj-resenje (KakoDoResenjaModal.tsx, Korak 10e-5a), deljen između oba ekrana.
  const [prikaziKakoDo, setPrikaziKakoDo] = useState(false);

  // Isti obrazac kao DodajPrihodPanel.tsx (Korak 9d-2): sinhronizuje server-ske greške u lokalno stanje
  // SAMO kad se "uToku" promeni (ne u useEffect-u - bezbedno jer je ovo state OVE komponente), da bi
  // svaka naredna izmena polja mogla sama da obriše SVOJU grešku (onChange ispod).
  const [bioUToku, setBioUToku] = useState(uToku);
  if (uToku !== bioUToku) {
    setBioUToku(uToku);
    if (!uToku && Object.keys(stanje.greske).length > 0) {
      setGreske(stanje.greske);
    }
  }

  const ukupnoPara = ukupnoMesecno(
    STAVKE_RESENJA.map((s) => ({
      monthlyAmount: Math.round(brojUzLenjijuProveru(vals[s.vrsta]) * 100),
    })),
  );

  return (
    <div className={styles.sadrzaj}>
      <Mrvice stavke={[{ naziv: "Porez i rokovi", href: "/porez" }, { naziv: "Unesi ručno" }]} />
      <PageHeader
        naslov="Unesi iznose ručno"
        opis="Prepiši mesečne iznose sa rešenja, jedan po jedan. Račun primaoca i poziv na broj možeš da dodaš odmah ili kasnije."
      />
      <form action={formAction} className={styles.red}>
        {initial.uploadId && <input type="hidden" name="uploadId" value={initial.uploadId} />}
        {/* leviStub/desniStub su "display:contents" na telefonu (CSS) - redosled kartica ispod tamo
            prati isključivo "order" na svakoj kartici (karticaMesecniIznosi/karticaUkupno/
            karticaStaSeDesava/karticaGdeDaNadjem), ne mesto u ovom stablu. Desktop/tablet ostaju
            nepromenjeni (leviStub/desniStub su i dalje prave dve kolone). */}
        <div className={styles.leviStub}>
          <div className={`${styles.kartica} ${styles.karticaMesecniIznosi}`}>
            <span className={styles.karticaNaslov}>Mesečni iznosi iz rešenja</span>
            <div>
              {STAVKE_RESENJA.map((stavka) => {
                const Ikona = IKONICE[stavka.vrsta];
                return (
                  <div key={stavka.vrsta} className={styles.redStavke}>
                    <div className={styles.redStavkeGlavni}>
                      <div className={styles.redStavkeGornje}>
                        <span className={styles.ikonaKrug}>
                          <Ikona size={22} />
                        </span>
                        <div className={styles.labelaBlok}>
                          <span>{stavka.naziv}</span>
                          <span className={styles.pomocniTekst}>{stavka.pomoc}</span>
                        </div>
                      </div>
                      <Polje
                        label={stavka.naziv}
                        name={stavka.vrsta}
                        inputMode="decimal"
                        autoComplete="off"
                        className={styles.unosOmot}
                        value={vals[stavka.vrsta]}
                        error={greske[stavka.vrsta]}
                        disabled={uToku}
                        desno={<span className={styles.pomocniTekst}>din</span>}
                        onChange={(e) => {
                          const vrednost = e.target.value;
                          setVals((v) => ({ ...v, [stavka.vrsta]: vrednost }));
                          setGreske((g) => ({ ...g, [stavka.vrsta]: undefined }));
                        }}
                      />
                    </div>
                    {/* Korak 10c-1: oba polja opciona, isti stil (visina/obrub/tipografija) kao polje za
                        iznos iznad - jedan pored drugog na desktopu, jedno ispod drugog do 767px (CSS). */}
                    <div className={styles.redDodatnaPolja}>
                      <Polje
                        label="Račun primaoca"
                        name={imePoljaRacuna(stavka.vrsta)}
                        autoComplete="off"
                        className={styles.unosOmotDodatno}
                        value={vals[imePoljaRacuna(stavka.vrsta)]}
                        error={greske[imePoljaRacuna(stavka.vrsta)]}
                        disabled={uToku}
                        onChange={(e) => {
                          const vrednost = e.target.value;
                          const kljuc = imePoljaRacuna(stavka.vrsta);
                          setVals((v) => ({ ...v, [kljuc]: vrednost }));
                          setGreske((g) => ({ ...g, [kljuc]: undefined }));
                        }}
                      />
                      <Polje
                        label="Poziv na broj"
                        name={imePoljaPoziva(stavka.vrsta)}
                        autoComplete="off"
                        className={styles.unosOmotDodatno}
                        value={vals[imePoljaPoziva(stavka.vrsta)]}
                        error={greske[imePoljaPoziva(stavka.vrsta)]}
                        disabled={uToku}
                        onChange={(e) => {
                          const vrednost = e.target.value;
                          const kljuc = imePoljaPoziva(stavka.vrsta);
                          setVals((v) => ({ ...v, [kljuc]: vrednost }));
                          setGreske((g) => ({ ...g, [kljuc]: undefined }));
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className={styles.dugmad}>
              <Button type="submit" varijanta="primarno" disabled={uToku}>
                {uToku ? "Čuvam..." : "Sačuvaj iznose"}
              </Button>
              <Button
                type="button"
                varijanta="sekundarno"
                disabled={uToku}
                onClick={() => router.push("/porez")}
              >
                Nazad
              </Button>
            </div>
          </div>
          <div className={`${styles.karticaMala} ${styles.karticaGdeDaNadjem}`}>
            <span className={styles.karticaNaslov}>Gde da nađem iznose?</span>
            <span style={{ fontSize: "1rem", lineHeight: 1.5, color: "var(--color-text-muted)" }}>
              Uz rešenje stižu četiri uplatnice. Svaka ima svoj iznos.
            </span>
            <button
              type="button"
              className={`${styles.link} ${styles.linkDugme}`}
              onClick={() => setPrikaziKakoDo(true)}
            >
              Kako do rešenja
            </button>
          </div>
        </div>
        <div className={styles.desniStub}>
          <div className={styles.karticaUkupno}>
            <span className={styles.ukupnoLabela}>Ukupno mesečno</span>
            <span className={styles.ukupnoIznos}>{formatNovacPuno(ukupnoPara, "RSD")}</span>
            <span className={styles.pilulaNepotvrdjeno}>
              <IkonaUpozorenje size={14} />
              Nepotvrđeno
            </span>
          </div>
          <div className={`${styles.karticaMala} ${styles.karticaStaSeDesava}`}>
            <span className={styles.karticaNaslov}>Šta se dešava kad sačuvaš</span>
            {KORACI.map((korak, i) => (
              <div key={korak.naslov} className={styles.korakRed}>
                <span className={styles.korakBedz}>{i + 1}</span>
                <div className={styles.korakTekst}>
                  <span>{korak.naslov}</span>
                  <span className={styles.korakOpis}>{korak.opis}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </form>
      {prikaziKakoDo && <KakoDoResenjaModal onClose={() => setPrikaziKakoDo(false)} />}
    </div>
  );
}
