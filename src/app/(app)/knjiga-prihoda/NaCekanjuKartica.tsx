// "Na čekanju" (zadatak "Prihod na čekanju", frejm PnK1/PnK2) - prikazuje se SAMO kad ima stavki (uslov u
// KnjigaPrihodaTab.tsx, ne ovde - isti obrazac kao UdeoKlijenataKartica). Dugme "Potvrdi" otvara DELJENI
// dijalog "Stigla je uplata?" (isti kao Početna/zvonce) - klik ovde NE otvara PrihodPanel (red detalja),
// za razliku od redova u glavnoj tabeli ispod.
"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { formatDatumSrpski } from "@/lib/datum";
import { formatNovacPuno } from "@/lib/money";
import { znackaNaCekanju, type PrihodRed } from "@/lib/prihodi";
import { PotvrdiUplataDialog } from "@/components/prihod-na-cekanju/PotvrdiUplataDialog";
import styles from "./NaCekanjuKartica.module.css";

export function NaCekanjuKartica({ redovi }: { redovi: PrihodRed[] }) {
  const [dijalogIncomeId, setDijalogIncomeId] = useState<string | null>(null);

  return (
    <div className={styles.kartica} data-testid="na-cekanju-kartica">
      <div className={styles.glava}>
        <div className={styles.glavaTekst}>
          <span className={styles.naslov}>Na čekanju</span>
          <span className={styles.podnaslov}>Ne ulaze u limit dok ne potvrdiš da je uplata stigla.</span>
        </div>
        <span className={styles.znacka}>{znackaNaCekanju(redovi)}</span>
      </div>

      <div className={styles.tabelaWrap}>
        <table className={styles.tabela}>
          <thead>
            <tr>
              <th>Rok</th>
              <th>Faktura</th>
              <th>Klijent</th>
              <th>Iznos</th>
              {/* "Status" (zadatak "uskladi sa okvirima" tačka 6: "tačno kao u PnK1/PnK2") - frejm ima ovaj
                  naslov iznad dugmeta "Potvrdi", ranije je ćelija bila prazna (<th />). */}
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {redovi.map((r) => (
              <tr key={r.id}>
                <td>{r.rokUplateIso ? formatDatumSrpski(new Date(r.rokUplateIso)) : "–"}</td>
                <td>{r.brojFakture ?? "–"}</td>
                <td className={styles.ellip} title={r.klijentIme ?? "–"}>
                  {r.klijentIme ?? "–"}
                </td>
                <td>{formatNovacPuno(r.iznos, r.valuta)}</td>
                <td>
                  <Button
                    type="button"
                    varijanta="sekundarno"
                    className={styles.dugmePotvrdi}
                    onClick={() => setDijalogIncomeId(r.id)}
                  >
                    Potvrdi
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={styles.karticeListaMobilna}>
        {redovi.map((r) => (
          <div key={r.id} className={styles.kartaReda}>
            <div className={styles.kartaRedGore}>
              <span className={styles.ellip} title={r.klijentIme ?? "–"}>
                {r.klijentIme ?? "–"}
              </span>
              <span>{formatNovacPuno(r.iznos, r.valuta)}</span>
            </div>
            <span className={styles.kartaRedSitno}>
              {r.brojFakture ?? "–"} · Rok {r.rokUplateIso ? formatDatumSrpski(new Date(r.rokUplateIso)) : "–"}
            </span>
            <Button
              type="button"
              varijanta="sekundarno"
              className={styles.dugmePotvrdi}
              onClick={() => setDijalogIncomeId(r.id)}
            >
              Potvrdi
            </Button>
          </div>
        ))}
      </div>

      {dijalogIncomeId && (
        <PotvrdiUplataDialog incomeId={dijalogIncomeId} onClose={() => setDijalogIncomeId(null)} />
      )}
    </div>
  );
}
