// Segmentirani prekidač (zadatak "uskladi zaglavlje i segment sa okvirima", tačka B) - jedan deljeni
// primitiv za sve pilula-prekidače u aplikaciji (ranije 3 nezavisna recepta: Kalendar .segment, Kalendar
// .cipoviLista, Knjiga-prihoda .podtabovi - videti .scratch-zaglavlje-segment/IZVESTAJ.md). "kao"
// određuje da li su stavke STVARNA navigacija (Link, menja URL - npr. Kalendar Mesec/Lista/Godina) ili
// klijentski tabovi (button, menja samo lokalni state - npr. Knjiga prihoda Devizni/Dinarski): nijedna od
// POSTOJEĆIH verzija nije imala aria/role (potvrđeno pregledom), pa se ovde bira ispravan obrazac za svaku
// umesto da se nagađa iz postojećeg koda - navigacija dobija <nav>+aria-current="page" (standardni obrazac
// za linkove koji menjaju stranicu), tabovi dobijaju role="tablist"/"tab"+aria-selected.
"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./Segment.module.css";

export type SegmentStavka = {
  kljuc: string;
  naziv: ReactNode;
  aktivna: boolean;
  href?: string;
  onClick?: () => void;
};

export function Segment({
  kao,
  stavke,
  ariaLabel,
  velicina = "podrazumevano",
  rastegnuto = false,
  aktivnaBoja = "automatska",
  className,
}: {
  kao: "navigacija" | "tabovi";
  stavke: SegmentStavka[];
  ariaLabel: string;
  velicina?: "podrazumevano" | "kompaktno";
  rastegnuto?: boolean;
  // "fiksnoTamna" (Knjiga prihoda podtabovi, potvrđeno e2e/tamna-tema-boje.spec.ts + PlacanjeMeseca.
  // module.css "crna boja u obe teme") - aktivna stavka je UVEK skoro crna/beli tekst, umesto
  // "automatske" (svetla/tamna po temi, Kalendar).
  aktivnaBoja?: "automatska" | "fiksnoTamna";
  className?: string;
}) {
  const klasa = [
    styles.segment,
    velicina === "kompaktno" ? styles.kompaktno : "",
    rastegnuto ? styles.rastegnuto : "",
    aktivnaBoja === "fiksnoTamna" ? styles.fiksnoTamna : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");
  const stavkaKlasa = (aktivna: boolean) => `${styles.stavka} ${aktivna ? styles.stavkaAktivna : ""}`;

  if (kao === "navigacija") {
    return (
      <nav aria-label={ariaLabel} className={klasa}>
        {stavke.map((s) => (
          <Link
            key={s.kljuc}
            href={s.href ?? "#"}
            aria-current={s.aktivna ? "page" : undefined}
            className={stavkaKlasa(s.aktivna)}
          >
            {s.naziv}
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <div role="tablist" aria-label={ariaLabel} className={klasa}>
      {stavke.map((s) => (
        <button
          key={s.kljuc}
          type="button"
          role="tab"
          aria-selected={s.aktivna}
          onClick={s.onClick}
          className={stavkaKlasa(s.aktivna)}
        >
          {s.naziv}
        </button>
      ))}
    </div>
  );
}
