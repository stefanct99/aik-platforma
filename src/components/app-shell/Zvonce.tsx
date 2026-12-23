// Zvonce (obaveštenja) u gornjoj traci (Korak 10e-13, spec 5.4). Desktop: padajući panel ispod zvonca.
// Telefon: donji list (bottom sheet). ISTI obrazac kao TabelaDesktop/TabelaTelefon (NovoResenjeEkran.tsx)
// - DVA potpuna bloka u markupu, CSS (media upit) bira koji se prikazuje, umesto jednog rasporeda koji se
// presavija u oba oblika (ovde su razlike veće nego što bi jedan grid mogao da pokrije: padajući panel
// naspram lista koji izlazi sa dna ekrana).
//
// "Mark all read" se ne oslanja na automatsko osvežavanje servera posle akcije (isti rizik kao Korak
// 10e-12 - vidi izveštaj tog koraka, "Server Action auto-refresh erasing error state") - stanje liste se
// ažurira OVDE, lokalno, tek kad akcija uspe (isti obrazac kao DugmePrimeni.tsx).
"use client";

import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import { IkonaZvonce, IkonaKalendar, IkonaSat, IkonaX } from "@/components/ui/icons";
import dugmeStyles from "@/components/ui/Button.module.css";
import { oznaciSveKaoProcitanoAction } from "@/app/(app)/actions";
import { PotvrdiUplataDialog } from "@/components/prihod-na-cekanju/PotvrdiUplataDialog";
import styles from "./Zvonce.module.css";

export type ObavestenjeZaPrikaz = {
  id: string;
  naslov: string;
  tekst: string;
  vreme: string;
  procitano: boolean;
  // "Prihod na čekanju" (zadatak): akcija je ILI link (href) ILI dugme koje otvara deljeni dijalog
  // "Stigla je uplata?" (incomeId) - isti obrazac kao ObavestenjeZaPanel (obavestenja-db.ts).
  akcija: { naziv: string; href: string } | { naziv: string; incomeId: string } | null;
};

const PODESAVANJA_OBAVESTENJA_HREF = "/podesavanja/obavestenja";

// "Potvrdi" (incomeId, uplata) je primarno popunjeno dugme, "Plati"/ostale href akcije ostaju obrubljene
// (ispravka "tri vizuelna odstupanja", frejm OvZ1/OvZ2 - ranije su SVE koristile sekundarno).
function dugmeAkcijeKlase(varijanta: "primarno" | "sekundarno"): string {
  return `${dugmeStyles.dugme} ${dugmeStyles[varijanta]} ${styles.dugmePlati}`;
}

function Prazno() {
  return <p className={styles.prazno}>Nema novih obaveštenja.</p>;
}

// "Prihod na čekanju" (zadatak): ikonica se razlikuje SAMO za "uplata" stavke (sat, isto kao OvZ1.dc.html
// - r=9/"M12 7v5l3 2" u frejmu je praktično identično postojećoj IkonaSat, r=9/"M12 7v5l3.5 2", sitna
// razlika navedena u izveštaju) - sve ostale vrste obaveštenja zadržavaju kalendar kao do sada. incomeId
// (umesto href) je jedini signal da je stavka ove vrste - nema posebnog polja za "tip" u ObavestenjeZaPrikaz.
function IkonaStavke({ akcija }: { akcija: ObavestenjeZaPrikaz["akcija"] }) {
  const jeUplata = akcija != null && "incomeId" in akcija;
  return (
    <span className={styles.ikonaKrug}>
      {jeUplata ? <IkonaSat size={18} /> : <IkonaKalendar size={18} />}
    </span>
  );
}

export function Zvonce({
  obavestenja: pocetnaObavestenja,
  imaNeprocitanih: pocetnoImaNeprocitanih,
}: {
  obavestenja: ObavestenjeZaPrikaz[];
  imaNeprocitanih: boolean;
}) {
  const [otvoreno, setOtvoreno] = useState(false);
  const [lista, setLista] = useState(pocetnaObavestenja);
  const [imaNeprocitanih, setImaNeprocitanih] = useState(pocetnoImaNeprocitanih);
  const omotRef = useRef<HTMLDivElement>(null);
  const pomakRef = useRef(0);
  const [pomakSheeta, setPomakSheeta] = useState(0);
  // "Prihod na čekanju" (zadatak): incomeId stavke čiji je dijalog "Stigla je uplata?" trenutno otvoren -
  // null kad nijedan (deljena komponenta, ista kao Početna/Knjiga prihoda).
  const [uplataDijalogId, setUplataDijalogId] = useState<string | null>(null);

  function zatvori() {
    setOtvoreno(false);
    setPomakSheeta(0);
  }

  useEffect(() => {
    if (!otvoreno) return;

    function naKlik(dogadjaj: MouseEvent) {
      if (omotRef.current && !omotRef.current.contains(dogadjaj.target as Node)) zatvori();
    }
    function naTaster(dogadjaj: KeyboardEvent) {
      if (dogadjaj.key === "Escape") zatvori();
    }
    document.addEventListener("mousedown", naKlik);
    document.addEventListener("keydown", naTaster);
    return () => {
      document.removeEventListener("mousedown", naKlik);
      document.removeEventListener("keydown", naTaster);
    };
  }, [otvoreno]);

  async function oznaciSveKaoProcitano() {
    if (!imaNeprocitanih) return;
    setImaNeprocitanih(false);
    setLista((trenutno) => trenutno.map((o) => ({ ...o, procitano: true })));
    await oznaciSveKaoProcitanoAction();
  }

  function naPovuciPocetak(dogadjaj: ReactPointerEvent<HTMLDivElement>) {
    pomakRef.current = dogadjaj.clientY;
  }
  function naPovuciPomeraj(dogadjaj: ReactPointerEvent<HTMLDivElement>) {
    const delta = dogadjaj.clientY - pomakRef.current;
    if (delta > 0) setPomakSheeta(delta);
  }
  function naPovuciKraj() {
    if (pomakSheeta > 80) {
      zatvori();
    } else {
      setPomakSheeta(0);
    }
  }

  return (
    <div className={styles.omot} ref={omotRef}>
      <button
        type="button"
        className={styles.zvonce}
        onClick={() => setOtvoreno((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={otvoreno}
        aria-label="Obaveštenja"
      >
        <IkonaZvonce size={20} />
        {imaNeprocitanih && <span className={styles.tacka} aria-hidden="true" />}
      </button>

      {otvoreno && (
        <>
          {/* Desktop: padajući panel */}
          <div className={styles.panel} role="dialog" aria-modal="true" aria-label="Obaveštenja">
            <div className={styles.zaglavlje}>
              <span className={styles.naslov}>Obaveštenja</span>
              {imaNeprocitanih && (
                <button type="button" className={styles.link} onClick={() => void oznaciSveKaoProcitano()}>
                  Označi sve kao pročitano
                </button>
              )}
            </div>
            <div className={styles.lista}>
              {lista.length === 0 ? (
                <Prazno />
              ) : (
                lista.map((o) => (
                  <div key={o.id} className={styles.stavka}>
                    {!o.procitano && <span className={styles.stavkaTacka} aria-hidden="true" />}
                    <IkonaStavke akcija={o.akcija} />
                    <div className={styles.stavkaTekst}>
                      <span className={styles.stavkaNaslov}>{o.naslov}</span>
                      <span className={styles.stavkaOpis}>{o.tekst}</span>
                      {o.akcija && "incomeId" in o.akcija ? (
                        <button
                          type="button"
                          className={dugmeAkcijeKlase("primarno")}
                          onClick={() => {
                            setUplataDijalogId((o.akcija as { incomeId: string }).incomeId);
                            zatvori();
                          }}
                        >
                          {o.akcija.naziv}
                        </button>
                      ) : (
                        o.akcija && (
                          <Link href={o.akcija.href} className={dugmeAkcijeKlase("sekundarno")} onClick={zatvori}>
                            {o.akcija.naziv}
                          </Link>
                        )
                      )}
                    </div>
                    <span className={styles.stavkaVreme}>{o.vreme}</span>
                  </div>
                ))
              )}
            </div>
            <div className={styles.podnozje}>
              <Link href={PODESAVANJA_OBAVESTENJA_HREF} className={styles.link} onClick={zatvori}>
                Podešavanja obaveštenja
              </Link>
            </div>
          </div>

          {/* Telefon: donji list (bottom sheet) */}
          <div className={styles.sheetPozadina} onClick={zatvori} />
          <div
            className={styles.sheet}
            role="dialog"
            aria-modal="true"
            aria-label="Obaveštenja"
            style={pomakSheeta ? { transform: `translateY(${pomakSheeta}px)` } : undefined}
          >
            <div
              className={styles.rucka}
              onPointerDown={naPovuciPocetak}
              onPointerMove={naPovuciPomeraj}
              onPointerUp={naPovuciKraj}
            />
            <div
              className={styles.sheetZaglavlje}
              onPointerDown={naPovuciPocetak}
              onPointerMove={naPovuciPomeraj}
              onPointerUp={naPovuciKraj}
            >
              <span className={styles.sheetNaslov}>Obaveštenja</span>
              <button type="button" className={styles.sheetZatvori} onClick={zatvori} aria-label="Zatvori">
                <IkonaX size={18} />
              </button>
            </div>
            {imaNeprocitanih && (
              <button
                type="button"
                className={`${styles.link} ${styles.linkOznaciTelefon}`}
                onClick={() => void oznaciSveKaoProcitano()}
              >
                Označi sve kao pročitano
              </button>
            )}
            <div className={styles.listaTelefon}>
              {lista.length === 0 ? (
                <Prazno />
              ) : (
                lista.map((o) => (
                  <div key={o.id} className={styles.stavkaTelefon}>
                    {!o.procitano ? (
                      <span className={styles.stavkaTacka} aria-hidden="true" />
                    ) : (
                      <span className={styles.stavkaTackaRazmak} aria-hidden="true" />
                    )}
                    <div className={styles.stavkaTelefonSadrzaj}>
                      <div className={styles.stavkaTelefonGornjiRed}>
                        <span className={styles.stavkaNaslov}>{o.naslov}</span>
                        <span className={styles.stavkaVreme}>{o.vreme}</span>
                      </div>
                      <span className={styles.stavkaOpis}>{o.tekst}</span>
                      {o.akcija && "incomeId" in o.akcija ? (
                        <button
                          type="button"
                          className={dugmeAkcijeKlase("primarno")}
                          onClick={() => {
                            setUplataDijalogId((o.akcija as { incomeId: string }).incomeId);
                            zatvori();
                          }}
                        >
                          {o.akcija.naziv}
                        </button>
                      ) : (
                        o.akcija && (
                          <Link href={o.akcija.href} className={dugmeAkcijeKlase("sekundarno")} onClick={zatvori}>
                            {o.akcija.naziv}
                          </Link>
                        )
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
            <Link
              href={PODESAVANJA_OBAVESTENJA_HREF}
              className={`${styles.link} ${styles.linkPodnozjeTelefon}`}
              onClick={zatvori}
            >
              Podešavanja obaveštenja
            </Link>
          </div>
        </>
      )}
      {uplataDijalogId && (
        <PotvrdiUplataDialog
          incomeId={uplataDijalogId}
          onClose={() => setUplataDijalogId(null)}
          onConfirmed={() => {
            // Obaveštenje OSTAJE u istoriji (isto pravilo kao jePlatiSakriveno/rok_poreza) - samo dugme
            // nestaje, lokalno i odmah (router.refresh() u dijalogu je i onako osveži sa servera posle).
            setLista((trenutno) =>
              trenutno.map((o) =>
                o.akcija && "incomeId" in o.akcija && o.akcija.incomeId === uplataDijalogId
                  ? { ...o, akcija: null }
                  : o,
              ),
            );
          }}
        />
      )}
    </div>
  );
}
