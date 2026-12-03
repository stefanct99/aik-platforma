// "Novo rešenje za {godina}." (Korak 10e-12, PorNov) - server komponenta (nema sopstvenog klijentskog
// stanja osim dugmeta "Primeni", DugmePrimeni.tsx). Desktop i telefon imaju VIDNO drugačiji raspored
// tabele (grid kolone naspram naslaganih redova) - isti obrazac kao DodajResenjeForm.tsx/DokumentPanel
// (DVA potpuna bloka, CSS bira koji se prikazuje po širini ekrana), umesto pokušaja da se JEDAN grid
// presavije u oba oblika.
import Link from "next/link";
import { Mrvice } from "@/components/ui/Mrvice";
import { IkonaStrelicaDesno } from "@/components/ui/icons";
import dugmeStyles from "@/components/ui/Button.module.css";
import { formatNovacPuno } from "@/lib/money";
import { formatRazlikaNovca, type StavkaPoredjenja, type Znacka } from "@/lib/porez-novo-resenje";
import type { PoredjenjeZaEkran } from "@/lib/porez-novo-resenje-db";
import { potvrdiResenjeAction } from "../dodaj-resenje/actions";
import { primeniNacrtNovogResenjaAction } from "./actions";
import { DugmePrimeni } from "./DugmePrimeni";
import styles from "./NovoResenjeEkran.module.css";

const TEKST_ZNACKE: Record<Znacka, string> = {
  veci: "Iznosi su veći",
  manji: "Iznosi su manji",
  isti: "Iznosi su isti",
};

const KLASA_ZNACKE: Record<Znacka, string> = {
  veci: styles.znackaVeca,
  manji: styles.znackaManja,
  isti: styles.znackaIsta,
};

function klasaRazlike(razlikaPara: number): string {
  if (razlikaPara > 0) return styles.razlikaPozitivna;
  if (razlikaPara < 0) return styles.razlikaNegativna;
  return styles.razlikaNula;
}

function Podnaslov({ znacka }: { znacka: Znacka }) {
  if (znacka === "isti") {
    return <p className={styles.podnaslov}>Pročitao sam novo rešenje. Iznosi su isti kao do sada.</p>;
  }
  return (
    <>
      <p className={`${styles.podnaslov} ${styles.podnaslovDesktop}`}>
        Pročitao sam novo rešenje. Iznosi su se promenili, proveri razliku pre nego što ih primenim.
      </p>
      <p className={`${styles.podnaslov} ${styles.podnaslovTelefon}`}>
        Pročitao sam novo rešenje. Proveri razliku pre nego što je primenim.
      </p>
    </>
  );
}

function TabelaDesktop({
  stavke,
  ukupnoStaroPara,
  ukupnoNovoPara,
  ukupnoRazlikaPara,
}: {
  stavke: StavkaPoredjenja[];
  ukupnoStaroPara: number;
  ukupnoNovoPara: number;
  ukupnoRazlikaPara: number;
}) {
  const bezDin = (para: number) => formatNovacPuno(para, "RSD").replace(" din", "");
  const razlikaBezDin = (para: number) => formatRazlikaNovca(para, "RSD").replace(" din", "");
  return (
    <div className={styles.tabela}>
      <div className={styles.tabelaZaglavlje}>
        <span className={styles.naziv}>Uplata</span>
        <span className={styles.desno}>Do sada</span>
        <span className={styles.desno}>Novo</span>
        <span className={styles.desno}>Razlika</span>
      </div>
      {stavke.map((s) => (
        <div key={s.vrsta} className={styles.tabelaRed}>
          <span className={styles.naziv}>{s.naziv}</span>
          <span className={`${styles.desno} ${styles.staroPolje}`}>{bezDin(s.staroPara)}</span>
          <span className={styles.desno}>{bezDin(s.novoPara)}</span>
          <span className={`${styles.desno} ${klasaRazlike(s.razlikaPara)}`}>{razlikaBezDin(s.razlikaPara)}</span>
        </div>
      ))}
      <div className={styles.ukupnoKartica}>
        <span className={styles.naziv}>Ukupno mesečno</span>
        <span className={`${styles.desno} ${styles.ukupnoStaro}`}>{bezDin(ukupnoStaroPara)}</span>
        <span className={styles.desno}>{bezDin(ukupnoNovoPara)}</span>
        <span className={`${styles.desno} ${ukupnoRazlikaPara === 0 ? styles.ukupnoStaro : styles.ukupnoRazlika}`}>
          {razlikaBezDin(ukupnoRazlikaPara)}
        </span>
      </div>
    </div>
  );
}

function TabelaTelefon({
  stavke,
  ukupnoStaroPara,
  ukupnoNovoPara,
  ukupnoRazlikaPara,
}: {
  stavke: StavkaPoredjenja[];
  ukupnoStaroPara: number;
  ukupnoNovoPara: number;
  ukupnoRazlikaPara: number;
}) {
  return (
    <div className={styles.tabelaTelefon}>
      {stavke.map((s) => (
        <div key={s.vrsta} className={styles.redTelefon}>
          <span>{s.naziv}</span>
          <div className={styles.redTelefonIznosi}>
            <span className={styles.staroPolje}>{formatNovacPuno(s.staroPara, "RSD").replace(" din", "")}</span>
            <IkonaStrelicaDesno size={14} className={styles.strelicaReda} />
            <span>{formatNovacPuno(s.novoPara, "RSD")}</span>
            <span className={`${styles.razlikaTelefon} ${klasaRazlike(s.razlikaPara)}`}>
              {formatRazlikaNovca(s.razlikaPara, "RSD").replace(" din", "")}
            </span>
          </div>
        </div>
      ))}
      <div className={styles.ukupnoTelefon}>
        <span className={styles.ukupnoTelefonLabela}>Ukupno mesečno</span>
        <div className={styles.ukupnoTelefonRed}>
          <span className={styles.ukupnoTelefonIznos}>{formatNovacPuno(ukupnoNovoPara, "RSD")}</span>
          <span className={styles.ukupnoTelefonRazlika}>{formatRazlikaNovca(ukupnoRazlikaPara, "RSD")}</span>
        </div>
        <span className={styles.ukupnoTelefonStaro}>Do sada: {formatNovacPuno(ukupnoStaroPara, "RSD")}</span>
      </div>
    </div>
  );
}

const STAVKE_DESNE_KARTICE = [
  { naslov: "Nove uplate", opis: "Primenjuju se na sledeću akontaciju, uz nove QR kodove." },
  {
    naslov: "Trajni nalozi",
    opis: "Ako plaćaš trajnim nalogom, ažuriraj ga u banci. Podsetiću te.",
  },
  { naslov: "Stari iznosi", opis: "Ostaju sačuvani za prethodne uplate." },
];

// Isti obrazac kao PorezPregled.tsx/DodajResenjeForm.tsx (dugmeLinkKlase) - Button.module.css klase su
// pisane za <button> (nema podvlačenja po podrazumevanom ponašanju pregledača), ovde ide na <Link>.
function dugmeLinkKlase(): string {
  return `${dugmeStyles.dugme} ${dugmeStyles.sekundarno} ${styles.dugme}`;
}

export function NovoResenjeEkran({ poredjenje }: { poredjenje: PoredjenjeZaEkran }) {
  const { godina, poredjenje: p } = poredjenje;
  const primeniInfo = poredjenje.primeni;
  // Korak 10e-12: prosleđuje se u klijentsku komponentu (DugmePrimeni, "use client") - mora ostati
  // PRAVA (vezana) server akcija, ne nova obična funkcija/zatvaranje oko nje (Next.js to ne ume da
  // serijalizuje preko granice server/klijent - "Functions cannot be passed directly to Client
  // Components unless..."). .bind() na "use server" akciji JE podržan način da se doda argument.
  const primeni =
    primeniInfo.tip === "upload" ? potvrdiResenjeAction.bind(null, primeniInfo.uploadId) : primeniNacrtNovogResenjaAction;

  return (
    <div className={styles.sadrzaj}>
      <div className={styles.putanja}>
        <Mrvice stavke={[{ naziv: "Porez i rokovi", href: "/porez" }, { naziv: "Novo rešenje" }]} />
      </div>
      <Link href="/porez" className={styles.nazadTelefon}>
        <IkonaStrelicaDesno size={18} className={styles.strelicaNazad} />
        Porez i rokovi
      </Link>

      <div className={styles.zaglavlje}>
        <h1 className={styles.naslov}>Novo rešenje za {godina}.</h1>
        <Podnaslov znacka={p.znacka} />
      </div>

      <div className={styles.kolone}>
        <div className={styles.kartica}>
          <div className={styles.karticaZaglavlje}>
            <span className={styles.karticaNaslov}>Šta se promenilo</span>
            <span className={`${styles.znacka} ${KLASA_ZNACKE[p.znacka]}`}>{TEKST_ZNACKE[p.znacka]}</span>
          </div>
          <TabelaDesktop
            stavke={p.stavke}
            ukupnoStaroPara={p.ukupnoStaroPara}
            ukupnoNovoPara={p.ukupnoNovoPara}
            ukupnoRazlikaPara={p.ukupnoRazlikaPara}
          />
          <TabelaTelefon
            stavke={p.stavke}
            ukupnoStaroPara={p.ukupnoStaroPara}
            ukupnoNovoPara={p.ukupnoNovoPara}
            ukupnoRazlikaPara={p.ukupnoRazlikaPara}
          />
        </div>

        <div className={`${styles.kartica} ${styles.karticaDesna}`}>
          <span className={styles.karticaNaslov}>Šta se desi kad primeniš</span>
          <div className={styles.lista}>
            {STAVKE_DESNE_KARTICE.map((stavka, i) => (
              <div key={stavka.naslov} className={styles.stavkaRed}>
                <span className={styles.stavkaBedz}>{i + 1}</span>
                <div className={styles.stavkaTekst}>
                  <span>{stavka.naslov}</span>
                  <span className={styles.stavkaOpis}>{stavka.opis}</span>
                </div>
              </div>
            ))}
          </div>
          <div className={styles.dugmad}>
            <DugmePrimeni primeni={primeni} />
            <Link href={poredjenje.ispraviHref} className={dugmeLinkKlase()}>
              Ispravi iznose
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
