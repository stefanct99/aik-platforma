// Dodaj rešenje Poreske uprave (Korak 10e-1 upload -> Korak 10e-2 AI čitanje, frejm Rez2/PhRez2 ->
// Rez3/PhRez3) - BEZ ekrana za proveru pročitanih podataka (10e-3, Rez4c) i BEZ poređenja PIB-a (10e-4).
// "use client": prevlačenje fajla, biranje fajla i kopiranje adrese su interaktivni.
//
// Otpremanje i AI čitanje idu u JEDNOM zahtevu na server (nema još infrastrukture za posao u pozadini) -
// zato se, dok zahtev traje, prikazuje SAMO jedan od tri lažna koraka napretka koje frejm crta (zadatak:
// "prikaži samo onaj tekst koji odgovara onome što se stvarno radi") - "Čitam iznose poreza i doprinosa"
// (tačan tekst iz frejma Rez3), jer čitanje traje mnogo duže od samog čuvanja fajla. Druga dva koraka iz
// frejma ("Proveravam PIB i naziv firme", "Upoređujem doprinose sa stopama") OVDE NE POSTOJE - ta
// poređenja dolaze u kasnijim koracima (10e-3/10e-4), zato se ne prikazuju (bilo bi lažno obećanje).
// Kad server potvrdi USPEŠNO čitanje, red fajla ostaje sa stvarnom veličinom i statičan tekst "Rešenje je
// pročitano. Provera stiže u sledećem koraku." (bez prikaza pročitanih vrednosti, zadatak).
//
// Svaka greška (loš tip/veličina FAJLA iz 10e-1, ILI neuspelo ČITANJE iz 10e-2 - nepročitljiv fajl, fajl
// koji nije rešenje, greška servisa, istek vremena, dnevni limit) prikazuje se NA ISTOM mestu: kratka
// poruka ispod zone za prevlačenje, ista ta zona ostaje (korisnik odmah pokuša ponovo), bez novog ekrana.
// Ovo NIJE u nijednom frejmu (Rez2/Rez3/Rez4c/Rez5 ne pokazuju ovaj slučaj) - navedeno u izveštaju kao
// odluka koju sam samostalno doneo.
"use client";

import { useRef, useState, type DragEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Mrvice } from "@/components/ui/Mrvice";
import { IkonaUcitavanje } from "@/components/auth-shell/auth-icons";
import {
  IkonaFajl,
  IkonaKopiraj,
  IkonaKvacica,
  IkonaUpload,
  IkonaUpozorenje,
} from "@/components/ui/icons";
import { otpremiResenjeAction } from "./actions";
import styles from "./DodajResenjeForm.module.css";

type Stanje =
  | { tip: "prazno" }
  | { tip: "greska"; poruka: string }
  | { tip: "ucitavanje"; naziv: string }
  | { tip: "sacuvano"; naziv: string; velicinaBajtova: number };

// Isti stil kao formatNovacPuno/formatNovacKompaktno (money.ts) za zarez kao decimalni separator - ovde
// nema potrebe za punom tačnošću valute, samo čitljiva veličina fajla ("412 KB", "1,3 MB").
function formatVelicinu(bajtova: number): string {
  const kb = bajtova / 1024;
  if (kb < 1024) return `${Math.max(1, Math.round(kb))} KB`;
  return `${(kb / 1024).toFixed(1).replace(".", ",")} MB`;
}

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

export function DodajResenjeForm({ adresaZaPrijem }: { adresaZaPrijem: string }) {
  const [stanje, setStanje] = useState<Stanje>({ tip: "prazno" });
  const [prevlaci, setPrevlaci] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function posaljiFajl(fajl: File) {
    setStanje({ tip: "ucitavanje", naziv: fajl.name });
    const formData = new FormData();
    formData.set("fajl", fajl);
    const rezultat = await otpremiResenjeAction(formData);
    if (rezultat.ok) {
      setStanje({ tip: "sacuvano", naziv: rezultat.fileName, velicinaBajtova: rezultat.sizeBytes });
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
        {prikazujeZonu ? (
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
                {stanje.tip === "sacuvano" && (
                  <span className={styles.fajlVelicina}>{formatVelicinu(stanje.velicinaBajtova)}</span>
                )}
              </div>
            </div>
            {stanje.tip === "ucitavanje" ? (
              <span className={styles.fajlPoruka}>
                <IkonaUcitavanje size={20} className={styles.spiner} />
                Čitam iznose poreza i doprinosa...
              </span>
            ) : (
              <>
                <span className={styles.fajlPoruka}>Rešenje je pročitano.</span>
                <span className={styles.fajlNapomena}>Provera stiže u sledećem koraku.</span>
              </>
            )}
          </div>
        )}

        <div className={styles.mejlKartica}>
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
            {/* "Kako do rešenja" - frejm pokazuje samo link, ne i šta se dešava na klik (zadatak:
                "ne izmišljaj") - ostaje neinteraktivan tekst, isti princip kao postojeći inertni link u
                UnosIznosaForma.tsx/PorezPregled.tsx ("Trajni nalozi"). */}
            <a href="#" className={styles.link} onClick={(e) => e.preventDefault()}>
              Kako do rešenja
            </a>
            <a href="/porez/unos" className={styles.link}>
              Unesi iznose ručno
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
