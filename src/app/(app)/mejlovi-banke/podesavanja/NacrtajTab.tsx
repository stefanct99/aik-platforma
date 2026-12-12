"use client";

// "Dodaj potpis" -> "Nacrtaj" (Mb18/PhMb18, Korak 8d) - HTML canvas 200px visok, isprekidana osnovna
// linija (CSS, ne na platnu - vidi PotpisModal.module.css .platnoOsnovnaLinija), miš i dodir (pointer
// events, touch-action:none - zadatak), glatke linije preko kvadratne krive kroz sredine poteza (standardna
// tehnika za crtanje slobodnom rukom, isti princip kao "signature pad" biblioteke). Šalje se preko
// sacuvajPotpisCrtanjemAction DIREKTNO (ne <form>/useActionState - ISTI obrazac kao otpremiResenjeAction u
// porez/dodaj-resenje/actions.ts), jer PNG dolazi iz canvas.toBlob, ne iz pravog <input type="file">.
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { sacuvajPotpisCrtanjemAction } from "./actions";
import styles from "./PotpisModal.module.css";

const TINTA_POTPISA = "#1F2A6B";

type Tacka = { x: number; y: number };

export function NacrtajTab({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const platnoRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tackeRef = useRef<Tacka[]>([]);
  const crtaRef = useRef(false);

  const [imaPotpis, setImaPotpis] = useState(false);
  const [uToku, setUToku] = useState(false);
  const [greska, setGreska] = useState<string | null>(null);

  // Veličina platna u CSS pikselima dolazi od omotača (responzivan - puna širina modala), interno platno
  // je VEĆE za devicePixelRatio (oštrina na retina ekranima) - crtanje ispod i dalje računa u CSS
  // pikselima (ctx.scale), isto kao koordinate iz getBoundingClientRect.
  useEffect(() => {
    const omotac = platnoRef.current;
    const canvas = canvasRef.current;
    if (!omotac || !canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = omotac.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const ctx = canvas.getContext("2d");
    ctx?.scale(dpr, dpr);
  }, []);

  function tackaIzDogadjaja(dogadjaj: React.PointerEvent<HTMLCanvasElement>): Tacka {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: dogadjaj.clientX - rect.left, y: dogadjaj.clientY - rect.top };
  }

  function onPointerDown(dogadjaj: React.PointerEvent<HTMLCanvasElement>) {
    dogadjaj.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(dogadjaj.pointerId);
    crtaRef.current = true;
    tackeRef.current = [tackaIzDogadjaja(dogadjaj)];
    setImaPotpis(true);
    setGreska(null);
  }

  function onPointerMove(dogadjaj: React.PointerEvent<HTMLCanvasElement>) {
    if (!crtaRef.current) return;
    dogadjaj.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    tackeRef.current.push(tackaIzDogadjaja(dogadjaj));
    const tacke = tackeRef.current;
    const n = tacke.length;
    if (n < 3) return;

    const p0 = tacke[n - 3];
    const p1 = tacke[n - 2];
    const p2 = tacke[n - 1];
    const sredina1 = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
    const sredina2 = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };

    ctx.strokeStyle = TINTA_POTPISA;
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(sredina1.x, sredina1.y);
    ctx.quadraticCurveTo(p1.x, p1.y, sredina2.x, sredina2.y);
    ctx.stroke();
  }

  function zavrsiPotez() {
    crtaRef.current = false;
    tackeRef.current = [];
  }

  function obrisi() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
    setImaPotpis(false);
    setGreska(null);
  }

  async function sacuvaj() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setUToku(true);
    setGreska(null);
    canvas.toBlob(async (blob) => {
      if (!blob) {
        setGreska("Nije uspelo, pokušaj ponovo.");
        setUToku(false);
        return;
      }
      const formData = new FormData();
      formData.set("png", blob, "potpis.png");
      const rezultat = await sacuvajPotpisCrtanjemAction(formData);
      setUToku(false);
      if (!rezultat.sacuvano) {
        setGreska(rezultat.greska ?? "Nije uspelo, pokušaj ponovo.");
        return;
      }
      onSaved();
    }, "image/png");
  }

  return (
    <div className={styles.sadrzaj}>
      {greska && (
        <p className={styles.greska} role="alert">
          {greska}
        </p>
      )}

      <div ref={platnoRef} className={styles.platno}>
        <div className={styles.platnoOsnovnaLinija} />
        <canvas
          ref={canvasRef}
          className={styles.platnoCanvas}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={zavrsiPotez}
          onPointerLeave={zavrsiPotez}
          onPointerCancel={zavrsiPotez}
          data-testid="potpis-platno"
        />
      </div>

      <div className={styles.dugmadTelefon}>
        <Button
          type="button"
          varijanta="primarno"
          puniRed
          disabled={uToku || !imaPotpis}
          className={styles.dugmeTelefon}
          onClick={() => void sacuvaj()}
          data-testid="potpis-sacuvaj-crtanje"
        >
          {uToku ? "Čuvam..." : "Sačuvaj potpis"}
        </Button>
        <Button type="button" varijanta="sekundarno" puniRed disabled={uToku} className={styles.dugmeTelefon} onClick={obrisi}>
          Obriši
        </Button>
        <Button type="button" varijanta="sekundarno" puniRed disabled={uToku} className={styles.dugmeTelefon} onClick={onClose}>
          Otkaži
        </Button>
      </div>
      <div className={styles.dugmadDesktop}>
        <Button
          type="button"
          varijanta="primarno"
          disabled={uToku || !imaPotpis}
          onClick={() => void sacuvaj()}
          data-testid="potpis-sacuvaj-crtanje-desktop"
        >
          {uToku ? "Čuvam..." : "Sačuvaj potpis"}
        </Button>
        <Button type="button" varijanta="sekundarno" disabled={uToku} onClick={obrisi}>
          Obriši
        </Button>
        <Button type="button" varijanta="sekundarno" disabled={uToku} onClick={onClose}>
          Otkaži
        </Button>
      </div>
    </div>
  );
}
