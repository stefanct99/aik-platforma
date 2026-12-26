// AI knjigovođa - prikaz odgovora asistenta: pretvara rezultat parsirajOdgovorAsistenta/
// parsirajInlinePodebljano (src/lib/ai-odgovor-markdown.ts) isključivo u React elemente
// (p/br, strong, ul/ol/li) - nikad dangerouslySetInnerHTML, nikad HTML iz modela.
import { Fragment, type ReactNode } from "react";
import { type InlineDeo, parsirajInlinePodebljano, parsirajOdgovorAsistenta } from "@/lib/ai-odgovor-markdown";
import styles from "./OdgovorAsistenta.module.css";

function renderujInline(tekst: string, kljucPrefiks: string): ReactNode[] {
  return parsirajInlinePodebljano(tekst).map((deo: InlineDeo, i) =>
    "podebljano" in deo ? (
      <strong key={`${kljucPrefiks}-${i}`}>{deo.podebljano}</strong>
    ) : (
      <Fragment key={`${kljucPrefiks}-${i}`}>{deo.tekst}</Fragment>
    ),
  );
}

export function OdgovorAsistenta({ tekst }: { tekst: string }) {
  const blokovi = parsirajOdgovorAsistenta(tekst);

  return (
    <>
      {blokovi.map((blok, i) => {
        if (blok.vrsta === "lista") {
          return (
            <ul key={i} className={styles.lista}>
              {blok.stavke.map((stavka, j) => (
                <li key={j}>{renderujInline(stavka, `${i}-${j}`)}</li>
              ))}
            </ul>
          );
        }
        if (blok.vrsta === "numerisanaLista") {
          return (
            <ol key={i} className={styles.lista}>
              {blok.stavke.map((stavka, j) => (
                <li key={j}>{renderujInline(stavka, `${i}-${j}`)}</li>
              ))}
            </ol>
          );
        }
        return (
          <p key={i} className={styles.pasus}>
            {blok.linije.flatMap((linija, j) => [
              ...(j > 0 ? [<br key={`${i}-br-${j}`} />] : []),
              ...renderujInline(linija, `${i}-${j}`),
            ])}
          </p>
        );
      })}
    </>
  );
}
