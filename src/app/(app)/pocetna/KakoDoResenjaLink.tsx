// Link "Kako do rešenja" (frejmovi Poc1/Dash4_norez) - otvara ISTI modal koji već postoji za Porez i
// rokove (src/app/(app)/porez/dodaj-resenje/KakoDoResenjaModal.tsx, Korak 10e-5a). Ne pravi se novi modal
// sa drugačijim sadržajem: PhDash2 (telefon, stanje "nema rešenja") pokazuje bogatiji, drugačiji tekst na
// klik ("1. Otvori ePorezi", "2. Prijavi se"...), ALI taj sadržaj se ne poklapa sa postojećim modalom čiji
// je tekst dobijen DIREKTNO od korisnika (ne frejm, ne nagađanje - videti komentar u KakoDoResenjaModal) -
// postojeći modal je zadržan nepromenjen (zadatak: "ako već postoji u kodu, ne diraj je"), neslaganje je
// prijavljeno u izveštaju.
"use client";

import { useState } from "react";
import { KakoDoResenjaModal } from "@/app/(app)/porez/dodaj-resenje/KakoDoResenjaModal";
import styles from "./KakoDoResenjaLink.module.css";

export function KakoDoResenjaLink({ className }: { className?: string }) {
  const [otvoren, setOtvoren] = useState(false);
  return (
    <>
      <button type="button" className={`${styles.link} ${className ?? ""}`} onClick={() => setOtvoren(true)}>
        Kako do rešenja
      </button>
      {otvoren && <KakoDoResenjaModal onClose={() => setOtvoren(false)} />}
    </>
  );
}
