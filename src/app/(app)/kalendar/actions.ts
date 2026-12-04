// Kalendar (Korak 10f-3) - "Označi kao plaćeno" za državu (ceo mesec odjednom). ISTA logika/upsert kao
// /porez/placanje/[mesec]/actions.ts (oznaciMesecPlacenim je u istom fajlu/istoj logici kao
// oznaciStavkuPlacenom - porez-placanje-db.ts), samo za svih 4 stavke u jednoj transakciji - ne pravi
// drugi put beleženja plaćanja (zadatak).
"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { oznaciMesecPlacenim, type RezultatOznake } from "@/lib/porez-placanje-db";
import { sacuvajPodsetnikeKalendara, type PodsetniciKalendara } from "@/lib/notification-settings";

async function trenutniKorisnik() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");
  return session.user;
}

// "mesec" je uvek "YYYY-MM" (isti oblik kao KalendarDogadjaj/PodaciMeseca ključ meseca i ruta
// /porez/placanje/[mesec]) - raščlanjen ovde, isti princip kao placanje/[mesec]/actions.ts.
function raščlani(mesec: string): { godina: number; mesecBroj: number } {
  return { godina: Number(mesec.slice(0, 4)), mesecBroj: Number(mesec.slice(5, 7)) };
}

export async function oznaciMesecPlacenimAction(mesec: string): Promise<RezultatOznake> {
  const korisnik = await trenutniKorisnik();
  const { godina, mesecBroj } = raščlani(mesec);
  const rezultat = await oznaciMesecPlacenim(korisnik.id, godina, mesecBroj);
  if (rezultat.ok) {
    // Kalendar se osvežava preko router.push/router.refresh na pozivaocu (klijentska komponenta) -
    // revalidatePath je OVDE da i /porez i /porez/placanje/<mesec> (isti podaci, druga ruta) odmah
    // pokažu "Plaćeno" ako se korisnik tamo vrati, bez čekanja na njihov sopstveni revalidate.
    revalidatePath("/kalendar");
    revalidatePath("/porez");
    revalidatePath(`/porez/placanje/${mesec}`);
  }
  return rezultat;
}

// Panel "Podsetnici" (Korak 10f-4, ispravka) - "Sačuvaj" upisuje sva 4 prekidača u JEDNOM pozivu
// (sacuvajPodsetnikeKalendara - notification-settings.ts, jedan Prisma update, već atomičan). "Obaveštenje
// u aplikaciji" piše POSTOJEĆE polje rokoviPush (ista vrednost koju čita i Podešavanja › Obaveštenja),
// ostala tri su nova polja po ponudi (rokoviSedamDana/rokoviTriDana/rokoviNaDan, Korak 10f-4 migracija).
export type SacuvajPodsetnikeRezultat = { ok: true } | { ok: false; razlog: string };

export async function sacuvajPodsetnikeAction(vrednosti: PodsetniciKalendara): Promise<SacuvajPodsetnikeRezultat> {
  const korisnik = await trenutniKorisnik();
  try {
    await sacuvajPodsetnikeKalendara(korisnik.id, vrednosti);
  } catch {
    return { ok: false, razlog: "Čuvanje nije uspelo. Pokušaj ponovo." };
  }
  revalidatePath("/kalendar");
  revalidatePath("/podesavanja/obavestenja");
  return { ok: true };
}
