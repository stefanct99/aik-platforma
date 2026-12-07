"use client";

// Dugme "Ignoriši mejl" (Mb6/PhMb6, Korak "Mejlovi banke 5", zadatak tačka A, poslednji pasus) - mejl
// treba_pomoc BEZ iznosa/valute (nepoznat tip, AI nije prepoznao priliv) - NEMA tri opcije, samo ovo
// jedno dugme (postojećeg neutralnog stila, bez novog dizajna).
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { ignorisiMejlAction } from "./actions";
import styles from "./IgnorisiMejlKartica.module.css";

export function IgnorisiMejlKartica({ mejlId }: { mejlId: string }) {
  const router = useRouter();
  const [uToku, setUToku] = useState(false);
  const [greska, setGreska] = useState<string | null>(null);

  async function naIgnorisi() {
    setGreska(null);
    setUToku(true);
    try {
      const rezultat = await ignorisiMejlAction(mejlId);
      if (!rezultat.ok) {
        setGreska(rezultat.greska);
        return;
      }
      router.refresh();
    } finally {
      setUToku(false);
    }
  }

  return (
    <div className={styles.omot}>
      {greska && <span className={styles.greska}>{greska}</span>}
      <Button
        type="button"
        varijanta="sekundarno"
        className={styles.dugmeDodatno}
        disabled={uToku}
        onClick={naIgnorisi}
        data-testid="ignorisi-mejl"
      >
        {uToku ? "Sačekaj..." : "Ignoriši mejl"}
      </Button>
    </div>
  );
}
