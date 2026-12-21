// "Nadolazeći rokovi" (frejm Poc1/Poc2/Dash4_auto/Dash4_ima, spec 7.2 tačka 6) - ili lista rokova iz
// src/lib/porez-pregled-db.ts ucitajStanjePodeseno, ili (bez TaxDecision, frejm Dash4_norez/Dash4_press)
// prazno stanje "Dodaj rešenje Poreske uprave" - isti tekst/ikona kao postojeća
// src/app/(app)/porez/PorezPregled.tsx prazna kartica, ponovo napisano ovde (druga CSS datoteka, po
// ustaljenoj konvenciji projekta da svaka stranica ima sopstveni modul). SAMO prvi (najbliži) rok dobija
// istaknutu ćilibar karticu sa dugmetom "Plati"/pilulom - ostali su obični redovi sa "za N dana" tekstom
// (potvrđeno frejmom Dash4_ima, NIJE isti recept kao sve-tri-kartice na /porez).
import Link from "next/link";
import dugmeStyles from "@/components/ui/Button.module.css";
import { StatusZnacka } from "@/components/fakture/StatusZnacka";
import { IkonaFajl, IkonaKvacica, IkonaUpload } from "@/components/ui/icons";
import { formatNovacPuno } from "@/lib/money";
import { jeRokProsao, MESECI_SR, tekstKasnjenjaRoka } from "@/lib/porez-rokovi";
import type { PoreskiPregled } from "@/lib/porez-pregled-db";
import { KakoDoResenjaLink } from "./KakoDoResenjaLink";
import styles from "./NadolazeciRokoviKartica.module.css";

// Telefon (PhDash4): pilula skraćena na "Automatski" bez "iz banke" - potvrđeno frejmom.
function PilulaAutomatski() {
  return (
    <span className={styles.pilulaAutomatski}>
      <IkonaKvacica size={12} />
      Automatski<span className={styles.pilulaAutomatskiTekstPun}> iz banke</span>
    </span>
  );
}

function DatumPlocica({ datum, dospeva }: { datum: Date; dospeva?: boolean }) {
  const mesec = MESECI_SR[datum.getMonth()].slice(0, 3).toUpperCase();
  return (
    <span className={styles.datumPlocica}>
      <span className={`${styles.datumMesec} ${dospeva ? styles.datumMesecDospeva : ""}`}>{mesec}</span>
      <span className={styles.datumDan}>{datum.getDate()}</span>
    </span>
  );
}

// "za 30 dana" / "za 61 dan" (frejm Dash4_ima) - slaganje broja i imenice po srpskoj gramatici (1, 21,
// 31... "dan", ostalo "dana"), nema postojeće funkcije za ovo u projektu.
function zaKolikoDanaTekst(rok: Date, danas: Date): string {
  const pocetakDana = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dani = Math.round((pocetakDana(rok).getTime() - pocetakDana(danas).getTime()) / 86400000);
  const jednina = dani % 10 === 1 && dani % 100 !== 11;
  return `za ${dani} ${jednina ? "dan" : "dana"}`;
}

export function NadolazeciRokoviKartica({ pregled, danas }: { pregled: PoreskiPregled | null; danas: Date }) {
  if (!pregled) {
    return (
      <div className={styles.kartica} data-testid="nadolazeci-rokovi-kartica">
        <div className={styles.praznoRed}>
          <span className={styles.praznoIkona}>
            <IkonaFajl size={24} />
          </span>
          <div className={styles.praznoTekst}>
            <span className={styles.praznoNaslov}>Dodaj rešenje Poreske uprave</span>
            <span className={styles.praznoOpis}>
              Iz njega čitam tačne iznose poreza i doprinosa i pripremam uplate sa QR kodom. Bez njega ne znam koliko
              treba da platiš.
            </span>
          </div>
        </div>
        <div className={styles.praznoDugmad}>
          <Link href="/porez/dodaj-resenje" className={`${dugmeStyles.dugme} ${dugmeStyles.primarno}`}>
            <IkonaUpload size={18} />
            Dodaj rešenje
          </Link>
          <KakoDoResenjaLink />
        </div>
      </div>
    );
  }

  const [sledeca, ...ostalo] = pregled.sledeceUplate;
  const automatskoPlacanje = pregled.nacinPlacanja === "trajni_nalog";
  const kasni = jeRokProsao(danas, sledeca.rok);
  const napomenaRoka = tekstKasnjenjaRoka(sledeca.rok);

  return (
    <div className={styles.kartica} data-testid="nadolazeci-rokovi-kartica">
      <div className={styles.zaglavlje}>
        <span className={styles.naslov}>Nadolazeći rokovi</span>
        <Link href="/kalendar" className={styles.link}>
          Kalendar
        </Link>
      </div>
      <div className={styles.lista}>
        <div className={styles.redDospece} data-testid="rok-red">
          <div className={styles.redDospeceGlavno}>
            <DatumPlocica datum={sledeca.rok} dospeva />
            <div className={styles.sredina}>
              <span className={styles.redNaslov}>Akontacija za {sledeca.nazivMesecaUsluge}</span>
              <span className={styles.redIznosRed}>
                {formatNovacPuno(sledeca.ukupno, "RSD")}
                {automatskoPlacanje ? (
                  <PilulaAutomatski />
                ) : kasni ? (
                  <StatusZnacka status="kasni" tekst="Kasni" />
                ) : (
                  <span className={styles.pilulaTrebaPlatiti}>Treba platiti</span>
                )}
              </span>
              {napomenaRoka && <span className={styles.napomenaRoka}>{napomenaRoka}</span>}
            </div>
          </div>
          {!automatskoPlacanje && (
            <Link
              href={`/porez/placanje/${sledeca.kljucMeseca}`}
              className={`${dugmeStyles.dugme} ${dugmeStyles.primarno} ${styles.dugmePlati}`}
            >
              Plati
            </Link>
          )}
        </div>
        {ostalo.map((s) => (
          <div key={s.kljucMeseca} className={styles.red} data-testid="rok-red">
            <DatumPlocica datum={s.rok} />
            <div className={styles.sredina}>
              <span className={styles.redNaslov}>Akontacija za {s.nazivMesecaUsluge}</span>
              <span className={styles.redIznos}>
                {formatNovacPuno(s.ukupno, "RSD")}
                {automatskoPlacanje && <PilulaAutomatski />}
              </span>
              {/* Telefon (PhDash3): drugi red menja iznos za "za N dana"/pilulu - manje mesta, frejm ne
                  prikazuje iznos za ove (ne-sledeće) rokove. */}
              <span className={styles.drugiRedMobilno}>
                {automatskoPlacanje ? <PilulaAutomatski /> : zaKolikoDanaTekst(s.rok, danas)}
              </span>
            </div>
            {!automatskoPlacanje && <span className={styles.zaKolikoDana}>{zaKolikoDanaTekst(s.rok, danas)}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
