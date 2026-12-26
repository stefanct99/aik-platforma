// AI knjigovođa, Korak 3 od 3 - lista razgovora (frejm Ai3/Ai4: kolona "Razgovori" na desktopu; frejm
// PhAi5/PhAi6: zaseban pun ekran na telefonu - ISTI red/naslov, samo dodatno dugme "Novi razgovor" i
// krupnije stavke kad je `mobilniPun`, vidi AiEkran.module.css media upit na 1280px). Navigacija je obična
// <Link> (puna SSR runda, isti princip kao filter na /mejlovi-banke) - otvaranje razgovora NE ide kroz
// klijentski fetch, server (page.tsx) već učitava istoriju direktno iz baze.
"use client";

import Link from "next/link";
import { useState } from "react";
import { IkonaKanta } from "@/components/ui/icons";
import dugmeStyles from "@/components/ui/Button.module.css";
import { formatDatumRazgovora } from "@/lib/ai-razgovor-datum";
import type { AiRazgovorRed } from "@/lib/ai-razgovori-db";
import styles from "./RazgovoriLista.module.css";

export function RazgovoriLista({
  lista,
  aktivniId,
  mobilniPun = false,
  naBrisanje,
}: {
  lista: AiRazgovorRed[];
  aktivniId: string | null;
  mobilniPun?: boolean;
  naBrisanje: (razgovor: { id: string; naslov: string }) => void;
}) {
  const [sada] = useState(() => new Date());

  return (
    <div
      className={`${styles.kolona} ${mobilniPun ? styles.mobilniPun : ""}`}
      data-testid={mobilniPun ? "ai-razgovori-telefon" : "ai-razgovori-desktop"}
    >
      <div className={styles.zaglavlje}>
        <h2 className={styles.naslov}>Razgovori</h2>
        {mobilniPun && (
          <Link
            href="/ai"
            className={`${dugmeStyles.dugme} ${dugmeStyles.sekundarno}`}
            style={{ padding: "0 18px", borderRadius: 10, fontSize: "0.875rem" }}
          >
            Novi razgovor
          </Link>
        )}
      </div>
      {lista.length === 0 ? (
        <p className={styles.prazno}>Još nema razgovora.</p>
      ) : (
        <ul className={styles.lista}>
          {lista.map((r) => {
            const naslov = r.title?.trim() || "Novi razgovor";
            return (
              <li key={r.id} className={styles.stavka}>
                <Link
                  href={`/ai?r=${r.id}`}
                  className={`${styles.red} ${r.id === aktivniId ? styles.redAktivan : ""}`}
                  aria-current={r.id === aktivniId ? "page" : undefined}
                >
                  <span className={styles.redNaslov}>{naslov}</span>
                  <span className={styles.redVreme}>{formatDatumRazgovora(r.updatedAt, sada)}</span>
                </Link>
                <button
                  type="button"
                  className={styles.obrisi}
                  aria-label={`Obriši razgovor "${naslov}"`}
                  onClick={() => naBrisanje({ id: r.id, naslov })}
                >
                  <IkonaKanta size={16} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
