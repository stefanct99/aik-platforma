// Deljene pomoćne funkcije za simulaciju STVARNOG prijema mejla banke (vidi mejlovi-banke-prijem.spec.ts).
// Izdvojeno u običan (ne .spec.ts) modul (Korak 6c, dopuna) da bi i e2e/mejlovi-banke-auto-slanje.spec.ts
// mogao da ih ponovo iskoristi - uvoz jednog .spec.ts fajla iz drugog bi naterao Playwright da ponovo
// registruje testove odavde unutar fajla koji uvozi, pa je ovo premešteno ovde (ista konvencija kao
// e2e/db.ts, e2e/hex.ts, e2e/test-env.ts, e2e/auth.setup.ts).
import { randomBytes } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import { composeInboundAddress } from "../src/lib/inbound-mail";

// Garantovano JEDINSTVENA, ČISTO SLOVNA (bez cifara) reč po pozivu - izgledaPromenljivaVrednost
// (plan-obrasca.ts) filtrira SVAKU reč koja meša slovo i cifru (npr. "7a", "8g", "9h" - konvencija
// naziva koraka koju pozivaoci ovde često koriste u "natpis"/subject tekstu), pa se otisak NE SME
// osloniti na to da je pozivaočev tekst slučajno preživeo filter (dokazano: "8g"/"7a"/"9h" nazivi su
// upravo ovako kolidirali preko deljenog FormTemplate keša, aik_test - videti izveštaj).
function nasumicnaRecStabilnosti(): string {
  return randomBytes(8)
    .toString("hex")
    .replace(/[0-9]/g, (c) => "abcdefghij"[Number(c)]);
}

const TAJNA = process.env.INBOUND_MAIL_SECRET;

export function osnovnoTelo(
  telo: Partial<{
    from: string;
    subject: string;
    text: string;
    messageId: string;
    replyTo: string;
    attachments: unknown[];
  }>,
) {
  return {
    from: "Erste Bank <obavestenja@erstebank.rs>",
    subject: "Priliv na račun",
    text: "Nebitan tekst.",
    attachments: [] as unknown[],
    ...telo,
  };
}

const MARKERI_DEVIZNO_PREPOZNAT = [
  // Svaka uloga na SOPSTVENOM redu (različit y) - širok broj_fakture (do 200pt) bi se inače preklopio sa
  // godina_fakture/neto_iznos da su na istom redu (provera posle popune eksplicitno odbija preklapanje).
  "OBRASCI_TEST_ULOGA:sifra_osnova:TACKA:0:10:50:60:15:0.9",
  "OBRASCI_TEST_ULOGA:broj_fakture:TACKA:0:10:80:200:15:0.9",
  "OBRASCI_TEST_ULOGA:godina_fakture:TACKA:0:10:110:60:15:0.9",
  "OBRASCI_TEST_ULOGA:neto_iznos:TACKA:0:10:140:120:15:0.9",
  // Korak 8h ISPRAVKE (zadatak tačka 1) - "potpis" uloga mora biti prepoznatljiva i u FAKE režimu, inače
  // proveriMapu blokira svaki e2e test koji sad ima sačuvan potpis firme. x=300 (desna polovina strane),
  // y=20 (ispod svih ostalih ciljeva, koji počinju na y=50) - bez preklapanja.
  "OBRASCI_TEST_ULOGA:potpis:TACKA:0:300:20:150:30:0.9",
];
const MARKERI_DINARSKO_PREPOZNAT = [
  ...MARKERI_DEVIZNO_PREPOZNAT,
  "OBRASCI_TEST_ULOGA:partija_knjizenja:TACKA:0:10:170:200:15:0.9",
];

// Korak 8h NASTAVAK 3 (zadatak tačka 1/2): testovi koji simuliraju STVARAN prijem (/api/prijem-mejla) a
// očekuju "ceka_odobrenje" moraju sad priložiti STVARAN, prepoznatljiv sintetički PDF (isti princip kao
// mejlovi-banke-8b-pdf.spec.ts) - u suprotnom ekran odobravanja odmah prebacuje mejl na "Treba pomoć".
// "natpis" (obično test subject, SAMO za čitljivost u debagovanju) NE garantuje jedinstven otisak - zato
// se ispod dodaje i sopstvena nasumična reč (nasumicnaRecStabilnosti) na posebnom redu.
export async function sintetickiPrilogPoznatogObavestenja(natpis: string, jeDinarski = false) {
  const pdf = await PDFDocument.create();
  // Korak 8h ISPRAVKE: strana je viša (340, bila 300) i marker-tekst red počinje više (300, bio 260) -
  // dodat "potpis" marker (6. red za dinarski) bi inače sišao na y=185, baš na gornju ivicu polja
  // partija_knjizenja (y:170-185) - ovako ostaje bezbedno iznad svih TACKA ciljeva (najniži je y=50).
  const stranica = pdf.addPage([500, 340]);
  stranica.drawText(natpis, { x: 10, y: 320, size: 10 });
  stranica.drawText(nasumicnaRecStabilnosti(), { x: 10, y: 310, size: 10 });
  const markeri = jeDinarski ? MARKERI_DINARSKO_PREPOZNAT : MARKERI_DEVIZNO_PREPOZNAT;
  // Redovi markera su iznad y=225 - TACKA ciljevi (u markerima) su ispod y=195, da upisana vrednost
  // NIKAD ne preklopi sam tekst markera (provera posle popune eksplicitno odbija preklapanje sa postojećim
  // tekstom stranice).
  markeri.forEach((marker, i) => stranica.drawText(marker, { x: 10, y: 300 - i * 15, size: 10 }));
  const bajtovi = await pdf.save();
  return [
    { fileName: "obavestenje.pdf", mimeType: "application/pdf", contentBase64: Buffer.from(bajtovi).toString("base64") },
  ];
}

export async function posaljiMejl(
  page: import("@playwright/test").Page,
  inboundSlug: string,
  inboundCode: string,
  telo: ReturnType<typeof osnovnoTelo>,
) {
  return page.request.post("/api/prijem-mejla", {
    headers: { "x-inbound-secret": TAJNA ?? "" },
    data: { to: composeInboundAddress(inboundSlug, inboundCode), ...telo },
  });
}
