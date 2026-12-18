// Mejlovi banke, Korak 9i-2 ("Prodaj devize", Mb27-30) - standalone ruta (NAMERNO van (app) grupe - bez
// Sidebar/TopBar na desktopu), isti princip kao /mejlovi-banke/[id]/odobri/page.tsx. Dostupno svakom
// prijavljenom korisniku (nije vezano za konkretan priliv - zadatak tačka 2).
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getBusinessForUser } from "@/lib/business";
import { ucitajBrojCekaOdobrenje } from "@/lib/bank-emails-db";
import { ucitajPodatkeZaProdajuDeviza } from "@/lib/prodaja-deviza-db";
import { ucitajObavestenjaZaZvonce } from "@/lib/obavestenja-db";
import { formatRelativnoVreme } from "@/lib/obavestenja-vreme";
import { isValidTema } from "@/lib/theme";
import { ProdajDevizeEkran } from "./ProdajDevizeEkran";
import { ProdajDevizePrazno } from "./ProdajDevizePrazno";

export const instant = false;

export default async function ProdajDevizePage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const biznis = await getBusinessForUser(session.user.id);
  if (!biznis) redirect("/prijava");

  const podaci = await ucitajPodatkeZaProdajuDeviza(session.user.id);

  const danas = new Date();
  const [{ obavestenja, imaNeprocitanih }, mejloviBankeBrojCekaOdobrenje] = await Promise.all([
    ucitajObavestenjaZaZvonce(session.user.id, danas),
    ucitajBrojCekaOdobrenje(session.user.id),
  ]);
  const obavestenjaZaPrikaz = obavestenja.map((o) => ({
    id: o.id,
    naslov: o.naslov,
    tekst: o.tekst,
    vreme: formatRelativnoVreme(o.vreme, danas),
    procitano: o.procitano,
    akcija: o.akcija,
  }));

  const ime = session.user.name || "Korisnik";
  const inicijal = (ime.trim().charAt(0) || "?").toUpperCase();
  const tema = isValidTema(session.user.theme) ? session.user.theme : "sistem";

  if (!podaci.ok) {
    return (
      <ProdajDevizePrazno
        razlog={podaci.razlog}
        tema={tema}
        ime={ime}
        firma={biznis.name}
        inicijal={inicijal}
        mejloviBankeBrojCekaOdobrenje={mejloviBankeBrojCekaOdobrenje}
        obavestenja={obavestenjaZaPrikaz}
        imaNeprocitanih={imaNeprocitanih}
      />
    );
  }

  return (
    <ProdajDevizeEkran
      devizniRacuni={podaci.devizniRacuni}
      tema={tema}
      ownerName={podaci.ownerName}
      ime={ime}
      firma={biznis.name}
      inicijal={inicijal}
      mejloviBankeBrojCekaOdobrenje={mejloviBankeBrojCekaOdobrenje}
      obavestenja={obavestenjaZaPrikaz}
      imaNeprocitanih={imaNeprocitanih}
    />
  );
}
