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
}: {
  onBack: () => void;
  loading?: boolean;
  nextLabel?: string;
  loadingLabel?: string;
}) {
  return (
    <div className={styles.navRed}>
      <div className={styles.navNazad}>
        <Button type="button" varijanta="sekundarno" puniRed disabled={loading} onClick={onBack}>
          Nazad
        </Button>
      </div>
      <div className={styles.navNastavi}>
        <Button type="submit" varijanta="primarno" puniRed disabled={loading}>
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
