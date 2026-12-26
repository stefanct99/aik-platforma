// AI knjigovođa, Korak 3 od 3 (ekran) - server komponenta, aktivan razgovor ide kroz URL (searchParams
// "r"), isti princip kao filter na /mejlovi-banke (zadatak tačka 2: "ažuriraj listu i URL/stanje"). Lista i
// istorija otvorenog razgovora se učitavaju OVDE (server, direktno iz ai-razgovori-db.ts) - klijentska
// komponenta ih dobija kao početne podatke, bez dodatnog mrežnog poziva pri prvom učitavanju stranice.
// PageHeader se renderuje IZ AiEkran-a (ne ovde) - dugme u zaglavlju se na telefonu menja u dve ikonice
// (istorija/nov razgovor, frejm PhAi3/PhAi4), a to dugme mora da deli stanje ("lista otvorena na
// telefonu") sa ostatkom ekrana, što zahteva da budu u ISTOJ (klijentskoj) komponenti.
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { listaRazgovora, citajRazgovor } from "@/lib/ai-razgovori-db";
import { AiEkran } from "./AiEkran";

export const instant = false;

export default async function AiPage({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const { r } = await searchParams;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/prijava");

  const [pocetnaLista, pocetniRazgovor] = await Promise.all([
    listaRazgovora(session.user.id),
    r ? citajRazgovor(session.user.id, r) : Promise.resolve(null),
  ]);

  // key = aktivan razgovor: navigacija na drugi razgovor (<Link>, puna SSR runda) MORA da remontira
  // AiEkran da bi se njegovo lokalno stanje (poruke, tekst u toku...) resetovalo na nove početne podatke -
  // React inače samo ažurira isti čvor u mestu (isti JSX položaj), useState ignoriše nove props. Promena
  // URL-a TOKOM strimovanja (kad stigne nov razgovorId pre nego što postoji u listi) namerno NE ide ovim
  // putem (AiEkran tiho menja URL preko history.replaceState, bez SSR runde) - zato ne remontira
  // komponentu usred odgovora.
  return <AiEkran key={r ?? "__prazno__"} pocetnaLista={pocetnaLista} pocetniRazgovor={pocetniRazgovor} />;
}
