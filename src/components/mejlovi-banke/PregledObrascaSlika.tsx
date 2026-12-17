// Korak "Mejlovi banke 8h" (tačka 3) - crta STVARNO popunjen obrazac (PNG sa servera) unutar POSTOJEĆEG
// okvira papira (DokumentPapir.module.css/DokumentPapirCompact.module.css - isti okvir kao
// RasporedPrilivaDoc(Compact)/NalogZaProdajuDevizaDoc(Compact), koje ova komponenta zamenjuje na tabu
// "raspored"/"prodaja"). Dok prvi pregled ne stigne, ili ako pregled ne uspe (npr. obrazac nije
// prepoznat), papir ostaje isti okvir sa kratkom porukom umesto slike - NIKAD prazna/drugačija kutija.
import styles from "./DokumentPapir.module.css";
import stylesCompact from "./DokumentPapirCompact.module.css";

export type PregledObrascaStanje = { src: string | null; greska: string | null };

export function PregledObrascaSlika({ src, greska }: PregledObrascaStanje) {
  return (
    <div className={styles.papir} style={{ alignItems: "center", justifyContent: "center" }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- server-renderovan PNG (blob: URL), ne next/image.
        <img
          src={src}
          alt=""
          data-testid="pregled-obrasca-slika"
          style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
        />
      ) : (
        <span>{greska ?? "Pripremam pregled obrasca…"}</span>
      )}
    </div>
  );
}

export function PregledObrascaSlikaCompact({ src, greska }: PregledObrascaStanje) {
  return (
    <div
      className={stylesCompact.papir}
      style={{ display: "flex", alignItems: "center", justifyContent: "center" }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- server-renderovan PNG (blob: URL), ne next/image.
        <img
          src={src}
          alt=""
          data-testid="pregled-obrasca-slika"
          style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
        />
      ) : (
        <span>{greska ?? "Pripremam pregled obrasca…"}</span>
      )}
    </div>
  );
}
