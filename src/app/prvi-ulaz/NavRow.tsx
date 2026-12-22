import { Button } from "@/components/ui/Button";
import { IkonaUcitavanje } from "@/components/auth-shell/auth-icons";
import styles from "./PrviUlaz.module.css";

// "Nazad"/"Nastavi" red na koracima 2 i 3 (frejmovi BgOb21/BgOb31): desktop je razmak na krajevima
// (dugmad širine prema sadržaju, NE pola-pola kao stari onboarding), telefon je kolona obrnutog
// redosleda (Nastavi gore pun red, Nazad ispod pun red) - PhBgOb21/PhBgOb31 potvrđuju isti mobilni
// obrazac kao stari onboarding (src/app/onboarding/NavRow.tsx), samo drugačiji desktop raspored.
export function NavRow({
  onBack,
  loading,
  nextLabel = "Nastavi",
  loadingLabel,
  nextDisabled,
}: {
  onBack: () => void;
  loading?: boolean;
  nextLabel?: string;
  loadingLabel?: string;
  // Uvoz podataka (deo 2, ekran "ubacivanje fajlova") - "Nastavi" ostaje onemogućeno dok bar jedan fajl
  // nije pročitan (zadatak tačka 1), ali "Nazad" i dalje mora da radi - za razliku od "loading" (čuvanje
  // u toku), koji onemogućava OBA dugmeta.
  nextDisabled?: boolean;
}) {
  return (
    <div className={styles.navRed}>
      <div className={styles.navNazad}>
        <Button type="button" varijanta="sekundarno" puniRed disabled={loading} onClick={onBack}>
          Nazad
        </Button>
      </div>
      <div className={styles.navNastavi}>
        <Button type="submit" varijanta="primarno" puniRed disabled={loading || nextDisabled}>
          {loading ? (
            <>
              <IkonaUcitavanje size={20} className={styles.spiner} />
              {loadingLabel ?? "Čuvam..."}
            </>
          ) : (
            nextLabel
          )}
        </Button>
      </div>
    </div>
  );
}
