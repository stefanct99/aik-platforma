// AI knjigovođa, Korak 3 od 3 (ekran) - glavna klijentska komponenta: PageHeader + panel (kolona
// "Razgovori" + razgovor), frejmovi Ai3/Ai4 (desktop) i PhAi3/PhAi4 (telefon). Prazno stanje (frejmovi
// Ai1/Ai2/PhAi1/PhAi2) - bez kolone "Razgovori" i bez dugmeta u zaglavlju (pojavljuju se tek kad lista
// nije prazna), sa predlozima pitanja tačno iz frejma (desktop i telefon imaju blago različit tekst za
// drugi predlog - "za paušalce?" naspram kraćeg "limita?" - zato dva zasebna niza, ne jedan).
"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/app-shell/PageHeader";
import dugmeStyles from "@/components/ui/Button.module.css";
import {
  IkonaChevronDesno,
  IkonaFajl,
  IkonaIstorijaRazgovora,
  IkonaPlus,
  IkonaPosaljiPoruku,
  IkonaSparkle,
} from "@/components/ui/icons";
import { nazivAlataZaPrikaz } from "@/lib/ai-alati-nazivi";
import { izvuciTekstIzSadrzaja } from "@/lib/ai-poruka-sadrzaj";
import { parsirajSseBafer } from "@/lib/ai-sse-klijent";
import type { AiPoruka, AiRazgovorRed, AiRazgovorSaPorukama } from "@/lib/ai-razgovori-db";
import { ObrisiRazgovorDijalog } from "./ObrisiRazgovorDijalog";
import { OdgovorAsistenta } from "./OdgovorAsistenta";
import { RazgovoriLista } from "./RazgovoriLista";
import styles from "./AiEkran.module.css";

type PrikaznaPoruka = { id: string; uloga: "user" | "assistant"; tekst: string; alati: string[] };

function uPrikaznuPoruku(p: AiPoruka): PrikaznaPoruka {
  return { id: p.id, uloga: p.role, tekst: izvuciTekstIzSadrzaja(p.content), alati: p.toolsUsed };
}

const PORUKA_GRESKE_PODRAZUMEVANA = "AI knjigovođa trenutno nije dostupan, pokušaj ponovo malo kasnije.";

// Frejmovi Ai1 (desktop) i PhAi1 (telefon) - tekst predloga je skoro isti, drugi red se razlikuje.
const PREDLOZI_DESKTOP = [
  "Pitaj AI knjigovođu za svoju banku",
  "Koliko mi je ostalo do limita za paušalce?",
  "Šta da uradim sa deviznim prilivom?",
];
const PREDLOZI_TELEFON = ["Pitaj AI knjigovođu za svoju banku", "Koliko mi je ostalo do limita?", "Šta da uradim sa deviznim prilivom?"];

export function AiEkran({
  pocetnaLista,
  pocetniRazgovor,
}: {
  pocetnaLista: AiRazgovorRed[];
  pocetniRazgovor: AiRazgovorSaPorukama | null;
}) {
  const router = useRouter();
  const [lista, setLista] = useState<AiRazgovorRed[]>(pocetnaLista);
  const [aktivniId, setAktivniId] = useState<string | null>(pocetniRazgovor?.id ?? null);
  const [poruke, setPoruke] = useState<PrikaznaPoruka[]>(() => (pocetniRazgovor?.poruke ?? []).map(uPrikaznuPoruku));
  const [unos, setUnos] = useState("");
  const [saljeSe, setSaljeSe] = useState(false);
  const [tekstUToku, setTekstUToku] = useState("");
  const [alatiUToku, setAlatiUToku] = useState<string[]>([]);
  const [greska, setGreska] = useState<string | null>(null);
  const [listaOtvorenaNaTelefonu, setListaOtvorenaNaTelefonu] = useState(false);
  const [zaBrisanje, setZaBrisanje] = useState<{ id: string; naslov: string } | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const jePriDnuRef = useRef(true);

  useEffect(() => {
    if (jePriDnuRef.current) {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
    }
  }, [poruke, tekstUToku]);

  function naPomeranjeRazgovora() {
    const el = scrollRef.current;
    if (!el) return;
    jePriDnuRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
  }

  async function posaljiPoruku(tekstPredloga?: string) {
    const tekstPoslat = (tekstPredloga ?? unos).trim();
    if (!tekstPoslat || saljeSe) return;

    const idZaSlanje = aktivniId;
    setPoruke((prev) => [...prev, { id: `privremeno-${Date.now()}`, uloga: "user", tekst: tekstPoslat, alati: [] }]);
    setUnos("");
    setSaljeSe(true);
    setGreska(null);
    setTekstUToku("");
    setAlatiUToku([]);
    jePriDnuRef.current = true;

    let tekstAkumulirano = "";
    let alatiAkumulirano: string[] = [];
    let porukaIdNova: string | null = null;
    let greskaPrimljena: string | null = null;

    try {
      const odgovor = await fetch("/api/ai-knjigovodja/poruka", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(idZaSlanje ? { poruka: tekstPoslat, razgovorId: idZaSlanje } : { poruka: tekstPoslat }),
      });

      if (!odgovor.ok) {
        const tekstGreske = (await odgovor.text().catch(() => "")).trim();
        setGreska(tekstGreske || PORUKA_GRESKE_PODRAZUMEVANA);
        return;
      }

      const reader = odgovor.body?.getReader();
      if (!reader) throw new Error("Nema tela odgovora.");
      const decoder = new TextDecoder();
      let bafer = "";

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bafer += decoder.decode(value, { stream: true });
        const parsirano = parsirajSseBafer(bafer);
        bafer = parsirano.ostatak;

        for (const dogadjaj of parsirano.dogadjaji) {
          if (dogadjaj.tip === "razgovor") {
            const noviId = dogadjaj.razgovorId;
            if (noviId !== idZaSlanje) {
              const naslovAuto = tekstPoslat.slice(0, 60).trim() || tekstPoslat.slice(0, 60);
              setLista((prev) => [{ id: noviId, title: naslovAuto, createdAt: new Date(), updatedAt: new Date() }, ...prev]);
              setAktivniId(noviId);
            } else {
              setLista((prev) => {
                const postojeci = prev.find((red) => red.id === noviId);
                const ostali = prev.filter((red) => red.id !== noviId);
                return [{ ...(postojeci ?? { id: noviId, title: null, createdAt: new Date() }), updatedAt: new Date() }, ...ostali];
              });
            }
            window.history.replaceState(null, "", `/ai?r=${noviId}`);
          } else if (dogadjaj.tip === "alat") {
            if (!alatiAkumulirano.includes(dogadjaj.naziv)) alatiAkumulirano = [...alatiAkumulirano, dogadjaj.naziv];
            setAlatiUToku(alatiAkumulirano);
          } else if (dogadjaj.tip === "tekst") {
            tekstAkumulirano += dogadjaj.deo;
            setTekstUToku(tekstAkumulirano);
          } else if (dogadjaj.tip === "kraj") {
            porukaIdNova = dogadjaj.porukaId;
          } else if (dogadjaj.tip === "greska") {
            greskaPrimljena = dogadjaj.poruka;
          }
        }
      }

      if (greskaPrimljena) {
        setGreska(greskaPrimljena);
      } else if (porukaIdNova) {
        setPoruke((prev) => [...prev, { id: porukaIdNova as string, uloga: "assistant", tekst: tekstAkumulirano, alati: alatiAkumulirano }]);
      } else {
        setGreska(PORUKA_GRESKE_PODRAZUMEVANA);
      }
    } catch {
      setGreska("Veza je prekinuta. Proveri internet konekciju i pokušaj ponovo.");
    } finally {
      setTekstUToku("");
      setAlatiUToku([]);
      setSaljeSe(false);
    }
  }

  function naTaster(dogadjaj: KeyboardEvent<HTMLTextAreaElement>) {
    if (dogadjaj.key === "Enter" && !dogadjaj.shiftKey) {
      dogadjaj.preventDefault();
      void posaljiPoruku();
    }
  }

  const imaRazgovora = lista.length > 0;
  const praznaPoruke = poruke.length === 0 && !saljeSe;

  return (
    <div className={styles.korenStranice}>
      <PageHeader
        naslov="AI knjigovođa"
        opis="Pitaj me bilo šta o svom poslovanju."
        akcija={
          imaRazgovora ? (
            <>
              {/* Frejm Ai3/Ai4 (desktop): tekstualno dugme. Frejm PhAi3/PhAi4 (telefon): dve ikonice
                  (istorija razgovora, nov razgovor) umesto teksta - vidljivost prebacuje
                  AiEkran.module.css na 1280px, isti prag kao ostatak ekrana. Frejm Ai1/PhAi1 (zadatak,
                  ispravka): dok nema nijednog razgovora, ovo dugme/ikonice se uopšte ne prikazuju. */}
              <Link
                href="/ai"
                className={`${styles.novDesktop} ${dugmeStyles.dugme} ${dugmeStyles.sekundarno}`}
                style={{ padding: "0 18px", borderRadius: 10, fontSize: "0.875rem" }}
              >
                Novi razgovor
              </Link>
              <div className={styles.akcijeTelefon}>
                <button
                  type="button"
                  className={styles.ikonicaTelefon}
                  aria-label="Razgovori"
                  data-testid="ai-otvori-listu-telefon"
                  onClick={() => setListaOtvorenaNaTelefonu(true)}
                >
                  <IkonaIstorijaRazgovora size={20} />
                </button>
                <Link href="/ai" className={styles.ikonicaTelefon} aria-label="Novi razgovor">
                  <IkonaPlus size={20} />
                </Link>
              </div>
            </>
          ) : undefined
        }
      />

      <div className={styles.panel}>
        {imaRazgovora && (
          <div className={styles.razgovoriDesktop}>
            <RazgovoriLista
              lista={lista}
              aktivniId={aktivniId}
              naBrisanje={(r) => setZaBrisanje(r)}
            />
          </div>
        )}

        <div className={styles.chat}>
          <div ref={scrollRef} onScroll={naPomeranjeRazgovora} className={styles.poruke} data-testid="ai-poruke">
            <div className={styles.porukeUnutra}>
              {praznaPoruke ? (
                <div className={styles.prazno}>
                  <div className={styles.praznoIkonica}>
                    <IkonaSparkle size={36} />
                  </div>
                  <h2 className={styles.praznoNaslov}>Kako mogu da pomognem?</h2>
                  <p className={styles.praznoTekst}>Pitaj me o fakturama, porezu, deviznim prilivima ili mejlovima banke.</p>
                  <div className={styles.predloziDesktop}>
                    {PREDLOZI_DESKTOP.map((tekst) => (
                      <button key={tekst} type="button" className={styles.predlog} onClick={() => void posaljiPoruku(tekst)}>
                        <IkonaSparkle size={18} />
                        <span className={styles.predlogTekst}>{tekst}</span>
                        <IkonaChevronDesno size={16} />
                      </button>
                    ))}
                  </div>
                  <div className={styles.predloziTelefon}>
                    {PREDLOZI_TELEFON.map((tekst) => (
                      <button key={tekst} type="button" className={styles.predlog} onClick={() => void posaljiPoruku(tekst)}>
                        <IkonaSparkle size={18} />
                        <span className={styles.predlogTekst}>{tekst}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                poruke.map((p) => <PorukaRed key={p.id} poruka={p} />)
              )}
              {saljeSe && (tekstUToku.length > 0 || alatiUToku.length > 0) && (
                <PorukaRed poruka={{ id: "u-toku", uloga: "assistant", tekst: tekstUToku, alati: alatiUToku }} />
              )}
            </div>
          </div>

          {greska && (
            <div className={styles.greska} data-testid="ai-greska">
              {greska}
            </div>
          )}

          <div className={styles.trakaUnosa}>
            <textarea
              value={unos}
              disabled={saljeSe}
              onChange={(dogadjaj) => setUnos(dogadjaj.target.value)}
              onKeyDown={naTaster}
              placeholder="Pitaj AI knjigovođu"
              rows={1}
              className={styles.unos}
              data-testid="ai-unos"
            />
            <button
              type="button"
              onClick={() => void posaljiPoruku()}
              disabled={saljeSe}
              aria-label="Pošalji poruku"
              className={styles.posalji}
              data-testid="ai-posalji"
            >
              <IkonaPosaljiPoruku size={18} />
            </button>
          </div>
        </div>
      </div>

      {listaOtvorenaNaTelefonu && (
        <RazgovoriLista
          lista={lista}
          aktivniId={aktivniId}
          mobilniPun
          naBrisanje={(r) => setZaBrisanje(r)}
        />
      )}

      {zaBrisanje && (
        <ObrisiRazgovorDijalog
          razgovorId={zaBrisanje.id}
          naslov={zaBrisanje.naslov}
          onClose={() => setZaBrisanje(null)}
          onObrisano={() => {
            setLista((prev) => prev.filter((r) => r.id !== zaBrisanje.id));
            if (zaBrisanje.id === aktivniId) {
              router.push("/ai");
            }
          }}
        />
      )}
    </div>
  );
}

function PorukaRed({ poruka }: { poruka: PrikaznaPoruka }) {
  if (poruka.uloga === "user") {
    return (
      <div className={styles.redKorisnik}>
        <div className={styles.balonKorisnik}>{poruka.tekst}</div>
      </div>
    );
  }
  return (
    <div className={styles.redAsistent}>
      <div className={styles.avatar}>
        <IkonaSparkle size={16} />
      </div>
      <div className={styles.sadrzajAsistent}>
        {poruka.alati.length > 0 && (
          <div className={styles.oznakeAlata}>
            {poruka.alati.map((alat) => (
              <span key={alat} className={styles.oznakaAlata}>
                <IkonaFajl size={14} />
                {nazivAlataZaPrikaz(alat)}
              </span>
            ))}
          </div>
        )}
        {poruka.tekst && <OdgovorAsistenta tekst={poruka.tekst} />}
      </div>
    </div>
  );
}
