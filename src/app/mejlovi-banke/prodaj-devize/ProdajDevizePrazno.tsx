// Korak 9i-2 ("Prodaj devize", zadatak tačka 2, "firma bez deviznog/dinarskog računa") - jasna poruka sa
// vezom na podešavanja računa, isti stil kartice kao potvrda (Mb28). "use client" NIJE potrebno (nema
// stanja) - ali TemaProvider/FixedThemeTogglePill zahtevaju klijentski kontekst, zato se cela stranica
// renderuje kao server komponenta koja samo postavlja appShell (isti princip kao ProdajDevizeEkran.tsx,
// bez forme).
import Link from "next/link";
import { TemaProvider } from "@/components/app-shell/TemaContext";
import type { Tema } from "@/lib/theme";
import type { ObavestenjeZaPrikaz } from "@/components/app-shell/Zvonce";
import { FixedThemeTogglePill } from "@/components/app-shell/FixedThemeTogglePill";
import { TopBar } from "@/components/app-shell/TopBar";
import { BottomNav } from "@/components/app-shell/BottomNav";
import dugmeStyles from "@/components/ui/Button.module.css";
import styles from "./ProdajDevizePrazno.module.css";

const PORUKE: Record<"nema_deviznog_racuna" | "nema_dinarskog_racuna", { naslov: string; opis: string }> = {
  nema_deviznog_racuna: {
    naslov: "Nemaš još nijedan devizni račun",
    opis: "Da bih mogao da pripremim zahtev za prodaju deviza, prvo dodaj devizni račun u podešavanjima.",
  },
  nema_dinarskog_racuna: {
    naslov: "Nemaš podrazumevani dinarski račun",
    opis: "Dinare od prodaje banka uplaćuje na tvoj tekući račun - dodaj ga ili označi podrazumevanim u podešavanjima.",
  },
};

export function ProdajDevizePrazno({
  razlog,
  tema,
  ime,
  firma,
  inicijal,
  mejloviBankeBrojCekaOdobrenje,
  obavestenja,
  imaNeprocitanih,
}: {
  razlog: "nema_deviznog_racuna" | "nema_dinarskog_racuna";
  tema: Tema;
  ime: string;
  firma: string;
  inicijal: string;
  mejloviBankeBrojCekaOdobrenje: number;
  obavestenja: ObavestenjeZaPrikaz[];
  imaNeprocitanih: boolean;
}) {
  const poruka = PORUKE[razlog];
  return (
    <div className="appShell" data-theme={tema === "sistem" ? undefined : tema}>
      <TemaProvider initialTema={tema}>
        <div className={styles.desktop} data-testid="prodaja-devize-prazno-desktop">
          <div className={styles.kartica}>
            <div className={styles.sadrzaj}>
              <span className={styles.naslov}>{poruka.naslov}</span>
              <span className={styles.opis}>{poruka.opis}</span>
              <Link href="/podesavanja/racuni" className={`${dugmeStyles.dugme} ${dugmeStyles.primarno}`}>
                Podešavanja računa
              </Link>
            </div>
          </div>
        </div>

        <div className={styles.telefon} data-testid="prodaja-devize-prazno-telefon">
          <TopBar ime={ime} firma={firma} inicijal={inicijal} obavestenja={obavestenja} imaNeprocitanih={imaNeprocitanih} />
          <div className={styles.telefonOmot}>
            <div className={styles.karticaTelefon}>
              <div className={styles.sadrzaj}>
                <span className={styles.naslov}>{poruka.naslov}</span>
                <span className={styles.opis}>{poruka.opis}</span>
                <Link
                  href="/podesavanja/racuni"
                  className={`${dugmeStyles.dugme} ${dugmeStyles.primarno} ${dugmeStyles.puniRed}`}
                >
                  Podešavanja računa
                </Link>
              </div>
            </div>
          </div>
          <BottomNav ime={ime} firma={firma} inicijal={inicijal} mejloviBankeBrojCekaOdobrenje={mejloviBankeBrojCekaOdobrenje} />
        </div>
        <FixedThemeTogglePill />
      </TemaProvider>
    </div>
  );
}
