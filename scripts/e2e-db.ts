// Mali CLI koji E2E testovi (e2e/*.spec.ts) pozivaju kao poseban proces (execFileSync) kad im treba
// direktan upis/čitanje baze da provere nešto što UI sam ne pokazuje (npr. templateSnapshot). NIJE
// pozvano preko dinamičkog "import()" IZ Playwright testa - Playwright-ov sopstveni modul-loader za
// globalSetup/testove ne ume da učita generisanog Prisma klijenta (prisma/generated/client.ts koristi
// "import.meta", Node ga pod tim loader-om vidi kao CommonJS - "Cannot use import.meta outside a
// module"). tsx (ovaj proces) tu istu datoteku učitava bez problema - zato je ovo ODVOJEN proces.
//
// Upotreba: npx tsx --env-file=.env.local scripts/e2e-db.ts <komanda> '<json argumenti>'
// Ispisuje TAČNO JEDAN red JSON-a na stdout (rezultat), ili grešku na stderr + exit 1.
import { randomBytes, randomUUID } from "node:crypto";
import { config } from "dotenv";
import { PDFDocument } from "pdf-lib";
import { proveriDaJeTestBaza } from "../src/lib/test-db-safety";

config({ path: ".env.local" });
proveriDaJeTestBaza(process.env.DATABASE_URL_TEST);
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;

// Garantovano JEDINSTVENA, ČISTO SLOVNA (bez cifara) reč po pozivu - izgledaPromenljivaVrednost
// (plan-obrasca.ts) filtrira SVAKU reč koja meša slovo i cifru (npr. "7a", "8g", "9h" - konvencija
// naziva koraka koju pozivaoci često koriste u "obrazacNatpis" tekstu), pa se otisak NE SME osloniti na
// to da je pozivaočev tekst slučajno preživeo filter (dokazano: ovako su "8g"/"7a"/"9h" nazivi kolidirali
// preko deljenog FormTemplate keša, aik_test - videti izveštaj).
function nasumicnaRecStabilnosti(): string {
  return randomBytes(8)
    .toString("hex")
    .replace(/[0-9]/g, (c) => "abcdefghij"[Number(c)]);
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

// Korak 8h NASTAVAK 3 (zadatak tačka 1/2): mejl koji "create-bank-email" pravi DIREKTNO u "ceka_odobrenje"
// sad mora imati STVARAN, prepoznatljiv prilog (ekran odobravanja, page.tsx, u suprotnom ODMAH prebacuje
// mejl na "Treba pomoć" - aplikacija nikad ne šalje/prikazuje sopstveni imitiran dokument). Server čita
// ovaj sintetički PDF preko FAKE_MAPA_OBRASCA=1 (postavljeno u scripts/e2e-server.ts), isti princip kao
// e2e/mejlovi-banke-8b-pdf.spec.ts. "natpis" MORA biti jedinstven po pozivu - izgledaPromenljivaVrednost
// (plan-obrasca.ts) filtrira brojeve iz markera, pa bi dva poziva sa istim/praznim natpisom dobila ISTI
// otisak i lažno se poklopila preko deljenog FormTemplate keša (aik_test).
async function sintetickiPrilogPoznatogObavestenja(natpis: string, jeDinarski: boolean): Promise<Buffer> {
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
  return Buffer.from(await pdf.save());
}

async function main() {
  const komanda = process.argv[2];
  const argumenti = process.argv[3] ? JSON.parse(process.argv[3]) : {};
  const { prisma } = await import("../src/lib/prisma");

  switch (komanda) {
    case "invoice-by-number": {
      // "events" dodato (Korak "Mejlovi banke 5", korisnikova ispravka opcija A) - provera da li je
      // Istorija dobila "poslata" PRE "placena" kad je nacrt faktura povezana sa odobrenim prilivom banke;
      // postojeći pozivaoci ovo polje samo ignorišu (dodatak, ne menja postojeći oblik).
      const faktura = await prisma.invoice.findFirstOrThrow({
        where: { number: argumenti.number },
        include: { events: { orderBy: { datum: "asc" } } },
      });
      console.log(JSON.stringify(faktura));
      break;
    }
    case "find-draft-invoice-by-item-desc": {
      // (Popravka dugmeta "Sačuvaj nacrt" na formi, e2e/invoice-draft.spec.ts) - test treba pouzdano da
      // nađe BAŠ SVOJ nacrt preko liste faktura (bez filtriranja nacrta od ranijih testova u istom fajlu,
      // koji ima samo jednu zajedničku probnu firmu), umesto da nagađa koji red je "prvi" u UI listi.
      const faktura = await prisma.invoice.findFirstOrThrow({
        where: { status: "nacrt", items: { some: { desc: argumenti.desc } } },
        select: { id: true },
      });
      console.log(JSON.stringify(faktura));
      break;
    }
    case "set-default-template-accent": {
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      await prisma.invoiceTemplate.updateMany({
        where: { businessId: biznis.id, isDefault: true },
        data: { accentColor: argumenti.accentColor },
      });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "create-draft-invoice": {
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      const klijent = await prisma.client.findFirstOrThrow({
        where: { businessId: biznis.id, name: { contains: "Acme" } },
      });
      const faktura = await prisma.invoice.create({
        data: {
          businessId: biznis.id,
          clientId: klijent.id,
          number: `VIZ-${Date.now()}`,
          currency: "EUR",
          lang: "en",
          issueDate: new Date(),
          dueDays: 7,
          status: "nacrt",
          items: {
            create: [{ desc: "Vizuelna provera", qty: 1, price: 10000 }],
          },
        },
      });
      // Korak "Mejlovi banke 3": "broj" dodat uz "id" (ne menja postojeći oblik, samo dodaje polje) - test
      // dokumenta (e2e/mejlovi-banke-dokument.spec.ts) treba STVARAN broj fakture da ga poveže sa mejlom
      // banke (create-bank-email, "invoiceNumber"), bez pravljenja "placena" fakture (knjiga-prihoda.spec.ts
      // pretpostavlja da JEDINO taj fajl pravi "placena" fakture u ovom paketu).
      console.log(JSON.stringify({ id: faktura.id, broj: faktura.number }));
      break;
    }
    case "delete-invoice": {
      await prisma.invoice.deleteMany({ where: { id: argumenti.id } });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "delete-open-invoices": {
      // Korak 8e (e2e/mejlovi-banke-pomoc.spec.ts, "prazna lista") - "Poveži sa postojećom fakturom" sada
      // nudi SVE otvorene fakture firme (ne samo priliva valute), pa test prazne liste treba GARANTOVANI
      // nula - ne samo nula fakture koje je napravio TAJ test, nego i ostatak koji mogu ostaviti DRUGI
      // fajlovi u istom paketu (npr. e2e/invoice-draft.spec.ts pravi nacrte i namerno ih ne briše). Samo
      // nacrt/poslata (ista definicija "otvorena" kao getOtvoreneFaktureZaPovezivanje) - NE dira placena/
      // stornirana, isti princip opreza kao "kalendar-cisti" (ne krši pretpostavku
      // knjiga-prihoda.spec.ts-a da je ta datoteka jedina koja pravi "placena" fakture).
      const biznis = argumenti.businessId
        ? { id: argumenti.businessId as string }
        : await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      await prisma.invoice.deleteMany({ where: { businessId: biznis.id, status: { in: ["nacrt", "poslata"] } } });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "delete-client": {
      // Korak 6c dopuna (e2e/mejlovi-banke-auto-slanje.spec.ts) - čišćenje klijenata napravljenih SAMO za
      // taj fajl (npr. marker-klijent za simulaciju greške obaveštenja), isti princip kao "delete-invoice".
      // BankEmail.clientId je onDelete:SetNull (schema.prisma) - brisanje klijenta ne ruši povezane mejlove.
      await prisma.client.deleteMany({ where: { id: argumenti.id } });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "create-client": {
      // Korak "Mejlovi banke 5" (e2e/mejlovi-banke-pomoc.spec.ts) - minimalan klijent za A1 (postojeći
      // klijent, isto ime kao pošiljalac mejla) i A2 (klijent čija faktura se ponudi/poveže) fixture.
      const a = argumenti as { businessId?: string; name: string };
      const biznis = a.businessId
        ? { id: a.businessId }
        : await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      const klijent = await prisma.client.create({
        data: { businessId: biznis.id, name: a.name, address: "" },
      });
      console.log(JSON.stringify({ id: klijent.id }));
      break;
    }
    case "mark-bank-email-poslato": {
      // Korak "Mejlovi banke 5" (e2e/mejlovi-banke-pomoc.spec.ts) - simulira da je mejl "negde drugde" već
      // obrađen (konkurentan zahtev) PRE klika na dugme u testu - isti princip kao idempotentnost u koraku
      // 4 (atomski updateMany sa status-guard-om u WHERE delu).
      await prisma.bankEmail.update({ where: { id: argumenti.id as string }, data: { status: "poslato_banci" } });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "create-unpaid-invoice": {
      // Korak "Mejlovi banke 5" (e2e/mejlovi-banke-pomoc.spec.ts) - fleksibilnija verzija od
      // "create-draft-invoice" (ISTA ne dira se - druge specifikacije zavise od njenog fiksnog oblika):
      // valuta/klijent/firma su parametri, za opciju "Poveži sa postojećom fakturom" (druga valuta/tuđa
      // firma moraju da postoje kao fakture koje se NE smeju ponuditi/povezati).
      // Korak 8e dopuna: podrazumevani status je SAD "poslata" (ne "nacrt") - nacrt se više ne nudi/ne
      // prihvata za povezivanje (zadatak tačka 1), zato "čeka uplatu" po defaultu znači "poslata". Opcioni
      // "status" param ("nacrt"/"placena"/...) je i dalje tu, za testove koji NAMERNO prave fakturu koja
      // NE sme da se ponudi (npr. "odbija fakturu u statusu nacrt").
      const a = argumenti as {
        businessId?: string;
        clientName?: string;
        currency?: string;
        price?: number;
        status?: string;
      };
      const biznis = a.businessId
        ? { id: a.businessId }
        : await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      const klijent = await prisma.client.findFirstOrThrow({
        where: { businessId: biznis.id, name: { contains: a.clientName ?? "Acme" } },
      });
      const status = a.status ?? "poslata";
      const faktura = await prisma.invoice.create({
        data: {
          businessId: biznis.id,
          clientId: klijent.id,
          number: `NEPL-${Date.now()}-${Math.round(Math.random() * 1000)}`,
          currency: a.currency ?? "EUR",
          lang: "sr",
          issueDate: new Date(),
          dueDays: 7,
          status,
          sentAt: status === "poslata" || status === "placena" ? new Date() : null,
          items: { create: [{ desc: "Nepovezana faktura (E2E)", qty: 1, price: a.price ?? 10000 }] },
        },
      });
      console.log(JSON.stringify({ id: faktura.id, broj: faktura.number }));
      break;
    }
    case "find-client-by-name": {
      const a = argumenti as { businessId?: string; clientName: string };
      const biznis = a.businessId
        ? { id: a.businessId }
        : await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      const klijent = await prisma.client.findFirst({
        where: { businessId: biznis.id, name: { contains: a.clientName } },
      });
      console.log(
        JSON.stringify({
          id: klijent?.id ?? null,
          defaultCurrency: klijent?.defaultCurrency ?? null,
          // Korak 9k: čita se radi provere da ClientPanel čuvanje VIŠE ne dira ovu kolonu (ostaje što je bilo).
          fxMode: klijent?.fxMode ?? null,
        }),
      );
      break;
    }
    case "create-other-business": {
      // Druga, NEZAVISNA probna firma (drugi korisnik) - samo za proveru izolacije šablona po firmi
      // (template-isolation.spec.ts). Isti obrazac kao glavni probni nalog (scripts/e2e-seed.ts): pravi se
      // preko auth.api.signUpEmail + saveOnboardingStep1/2/finishOnboarding (ne ručnim Prisma.create, da bi
      // Business dobio sva obavezna izvedena polja - inboundSlug/inboundCode/calendarToken). Ne loguje se
      // nikad - testu treba samo businessId/templateId, za pokušaj pristupa IZ sesije glavnog probnog naloga.
      const { randomBytes } = await import("node:crypto");
      const { auth } = await import("../src/lib/auth");
      const {
        saveOnboardingStep1,
        saveOnboardingStep2,
        finishOnboarding,
        getBusinessForUser,
      } = await import("../src/lib/business");
      const sufiks = randomBytes(6).toString("hex");
      const email = `e2e-druga-firma-${sufiks}@aik-test.local`;
      await auth.api.signUpEmail({
        body: {
          name: "Druga Firma Vlasnik",
          email,
          password: `E2e-${randomBytes(9).toString("hex")}`,
        },
        headers: new Headers(),
        asResponse: false,
      });
      const korisnik = await prisma.user.findUniqueOrThrow({
        where: { email },
      });
      await prisma.user.update({
        where: { id: korisnik.id },
        data: { emailVerified: true },
      });
      await saveOnboardingStep1(korisnik.id, {
        ownerName: "Drugi Probni",
        name: "Druga Probna Firma (E2E)",
        pib: `E2E${sufiks}`.slice(0, 9),
        mb: `E2E${sufiks}`.slice(0, 8),
        delatnostCode: "62.10",
        delatnostName: "Računarsko programiranje",
        regDate: new Date("2024-01-01"),
      });
      await saveOnboardingStep2(korisnik.id, {
        street: "Druga 2",
        city: "Novi Sad",
        zip: "21000",
      });
      await finishOnboarding(korisnik.id);
      const biznis = await getBusinessForUser(korisnik.id);
      if (!biznis) throw new Error("Druga probna firma nije napravljena.");
      // saveOnboardingStep1 već pravi podrazumevani šablon - samo ga preimenuj/oboji da bude
      // raspoznatljiv (ime/boja koji ne postoje ni u jednoj drugoj probnoj firmi).
      const postojeciSablon = await prisma.invoiceTemplate.findFirstOrThrow({
        where: { businessId: biznis.id },
      });
      const sablon = await prisma.invoiceTemplate.update({
        where: { id: postojeciSablon.id },
        data: { name: "Tuđi šablon (E2E izolacija)", accentColor: "#FF00FF" },
      });
      console.log(
        JSON.stringify({
          userId: korisnik.id,
          businessId: biznis.id,
          templateId: sablon.id,
        }),
      );
      break;
    }
    case "delete-other-business": {
      // Cascade (schema.prisma) nosi sa sobom Business + InvoiceTemplate.
      await prisma.user.deleteMany({ where: { id: argumenti.userId } });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "create-firma-sa-pib": {
      // Druga, NEZAVISNA probna firma sa UNAPRED ZADATIM (validnim) PIB-om - za
      // profil-firma-pib-duplikat.spec.ts (popravka: čuvanje PIB-a koji je već zauzet nije smelo da sruši
      // ekran, P2002 na business_pib_key). Isti obrazac kao "create-other-business", samo sa PIB-om koji
      // test posle unosi KROZ pravu formu glavnog probnog naloga (zato mora proći isValidPib - obična
      // nasumična cifra NE prolazi kontrolnu sumu). Čisti se preko "delete-other-business" (generičko,
      // samo briše korisnika po id-u).
      const { randomBytes } = await import("node:crypto");
      const { auth } = await import("../src/lib/auth");
      const { saveOnboardingStep1, getBusinessForUser } = await import("../src/lib/business");
      const pib = String(argumenti.pib);
      const sufiks = randomBytes(6).toString("hex");
      const email = `e2e-firma-pib-${sufiks}@aik-test.local`;
      await auth.api.signUpEmail({
        body: {
          name: "Firma Sa Pib Vlasnik",
          email,
          password: `E2e-${randomBytes(9).toString("hex")}`,
        },
        headers: new Headers(),
        asResponse: false,
      });
      const korisnik = await prisma.user.findUniqueOrThrow({ where: { email } });
      await prisma.user.update({ where: { id: korisnik.id }, data: { emailVerified: true } });
      await saveOnboardingStep1(korisnik.id, {
        ownerName: "Firma Sa Pib Vlasnik",
        name: "Firma Sa Zauzetim Pib-om (E2E)",
        pib,
        mb: `9${sufiks}`.slice(0, 8),
        delatnostCode: "62.10",
        delatnostName: "Računarsko programiranje",
        regDate: new Date("2024-01-01"),
      });
      const biznis = await getBusinessForUser(korisnik.id);
      if (!biznis) throw new Error("Firma sa PIB-om nije napravljena.");
      console.log(JSON.stringify({ userId: korisnik.id, businessId: biznis.id }));
      break;
    }
    case "create-paid-invoice": {
      // Faktura NASTAJE već kao "placena" (ne nacrt pa posle oznaka) - createInvoiceWithHistory (isti kod
      // koji koristi i razvojni seed) tad SAMA pravi Income zapis (src/lib/invoices.ts) - baš ono što
      // Knjiga prihoda (Korak 9a) čita. Namerno BEZ rate/amountRsd (to je stvarno današnje stanje, Korak
      // 9b ih tek popunjava) - test:e2e za Knjigu prihoda ovo i proverava ("–" u koloni Kurs/U dinarima).
      const { createInvoiceWithHistory } = await import("../src/lib/invoices");
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      const klijent = await prisma.client.findFirstOrThrow({
        where: {
          businessId: biznis.id,
          name: { contains: argumenti.klijent as string },
        },
      });
      const datum = new Date(argumenti.datum as string);
      const faktura = await createInvoiceWithHistory(biznis.id, {
        clientId: klijent.id,
        currency: argumenti.valuta as string,
        lang: "en",
        issueDate: datum,
        dueDays: 7,
        items: [
          { desc: "E2E uplata", qty: 1, price: argumenti.iznos as number },
        ],
        status: "placena",
        sentAt: datum,
        paidDate: datum,
      });
      // "broj" opciono - samo da test (knjiga-prihoda.spec.ts) može da zada TAČAN, namerno dug broj fakture
      // (npr. "100/26-12") umesto automatski dodeljenog, da proveri da takav broj nikad ne bude skraćen u
      // koloni Faktura. Jedinstvenost brojeva po firmi (@@unique([businessId, number])) ostaje na testu.
      let broj = faktura.number;
      if (argumenti.broj) {
        broj = argumenti.broj as string;
        await prisma.invoice.update({
          where: { id: faktura.id },
          data: { number: broj },
        });
      }
      // "kurs" opciono (Korak 9b) - createInvoiceWithHistory NIKAD sam ne upisuje rate/amountRsd (markPaid
      // tok to ne radi, videti izveštaj Korak 9b); test za PRIKAZ stvarnog kursa (ne "–") mora da ga upiše
      // posebno, baš kao što to danas radi JEDINO scripts/popuni-probne-kurseve.ts za razvojnu bazu.
      if (argumenti.kurs) {
        const { izracunajIznosRsd } = await import("../src/lib/prihodi");
        const kurs = argumenti.kurs as number;
        const income = await prisma.income.findFirstOrThrow({
          where: { invoiceId: faktura.id },
        });
        await prisma.income.update({
          where: { id: income.id },
          data: {
            rate: kurs,
            amountRsd: izracunajIznosRsd(income.amount, kurs),
          },
        });
      }
      console.log(JSON.stringify({ id: faktura.id, broj }));
      break;
    }
    case "set-limit-income": {
      // Vizuelna provera banera upozorenja na limit (Korak 9f, e2e/visual.spec.ts) - JEDAN red koji se
      // ažurira (ne pravi novi svaki put) da ukupan klizni zbir (365 dana, ista logika kao
      // izracunajPausalniLimit) ode na traženi "procenat". Iznos ovog reda se računa iz ostatka (zbir
      // SVIH OSTALIH redova u istom periodu), ne iz apsolutnog broja - radi bez obzira koliko druge spec
      // datoteke ostave iza sebe. "datum"/gornja granica prozora su TRENUTAK poziva ("new Date()"), ne
      // ponoć UTC - src/app/(app)/pocetna/page.tsx poredi sa "danas = new Date()" (stvaran trenutak), ne sa
      // ponoći, pa bi ponoć kao gornja granica ISKLJUČILA iz zbira svaki red nastao kasnije istog dana
      // (npr. markInvoicePaid pri obradi ostalih spec fajlova) - stranica bi ga i dalje računala, pa bi
      // ukupno na stranici bilo VEĆE od traženog procenta (nađeno uživo kroz ceo e2e paket).
      const LIMIT = 600_000_000;
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      const sada = new Date();
      const pre365Dana = new Date(sada);
      pre365Dana.setUTCDate(pre365Dana.getUTCDate() - 365);

      const ostaliRedovi = await prisma.income.findMany({
        where: {
          businessId: biznis.id,
          id: argumenti.id ? { not: argumenti.id } : undefined,
          date: { gte: pre365Dana, lte: sada },
        },
      });
      // Ispravka: dinarski red RSD protivvrednost čita iz "amount", ne "amountRsd" (koji ostaje null za
      // dinarski - ista logika kao uPrihodRed u src/lib/prihodi-db.ts) - stari zbir je ovde ćutke tretirao
      // svaki dinarski red kao 0 i promašivao traženi procenat čim bi se nagomilalo dovoljno dinarskih
      // plaćenih faktura iz drugih spec fajlova (nađeno kroz ceo e2e paket, pocetna.spec.ts "90% limita").
      const ostatak = ostaliRedovi.reduce((s, r) => s + (r.kind === "dinarski" ? r.amount : (r.amountRsd ?? 0)), 0);
      const amountRsd = Math.round((argumenti.procenat / 100) * LIMIT - ostatak);

      const red = await prisma.income.upsert({
        where: { id: argumenti.id ?? "" },
        create: {
          businessId: biznis.id,
          date: sada,
          currency: "RSD",
          amount: amountRsd,
          rate: null,
          amountRsd,
          source: "rucno",
          kind: "dinarski",
          description: "VIZUELNA PROVERA - Korak 9f, briše se preko delete-limit-income",
        },
        update: { amount: amountRsd, amountRsd },
      });
      console.log(JSON.stringify({ id: red.id }));
      break;
    }
    case "delete-limit-income": {
      await prisma.income.deleteMany({ where: { id: argumenti.id } });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "udeo-klijenata-stanje": {
      // Udeo klijenata u prihodu (Korak 9g, e2e/udeo-klijenata.spec.ts) - čita POSTOJEĆE stanje istog
      // kliznog prozora (365 dana, ista logika kao set-limit-income/izracunajUdeoKlijenata) PRE nego što
      // test doda svoje redove, da test može da izračuna koliko treba da doda da sigurno pređe (ili
      // ostane ispod) 70% BEZ OBZIRA koliko su druge spec datoteke ostavile iza sebe u istom nalogu
      // (ceo e2e paket deli JEDAN probni nalog kroz čitav run - set-limit-income rešava isti problem na
      // isti način). Vraća ukupno (zbir svih redova sa clientId i iznosRsd u prozoru) i najveciIznos
      // (najveći POSTOJEĆI zbir po jednom klijentu) - test proverava da najveciIznos/ukupno već NIJE
      // >=70% pre "bez upozorenja" scenarija, i računa dominantan iznos u odnosu na ukupno za "sa
      // upozorenjem" scenario.
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      const danasPonoc = new Date();
      danasPonoc.setUTCHours(0, 0, 0, 0);
      const pre365Dana = new Date(danasPonoc);
      pre365Dana.setUTCDate(pre365Dana.getUTCDate() - 365);

      const redovi = await prisma.income.findMany({
        where: {
          businessId: biznis.id,
          date: { gte: pre365Dana, lte: danasPonoc },
          amountRsd: { not: null },
          clientId: { not: null },
        },
        select: { clientId: true, amountRsd: true },
      });
      const poKlijentu = new Map<string, number>();
      let ukupno = 0;
      for (const r of redovi) {
        ukupno += r.amountRsd!;
        poKlijentu.set(r.clientId!, (poKlijentu.get(r.clientId!) ?? 0) + r.amountRsd!);
      }
      const najveciIznos = poKlijentu.size > 0 ? Math.max(...poKlijentu.values()) : 0;
      console.log(JSON.stringify({ ukupno, najveciIznos }));
      break;
    }
    case "delete-manual-incomes": {
      // Čišćenje za e2e/dodaj-prihod.spec.ts (Korak 9d-2) - briše SAMO ono što "Dodaj prihod" pravi
      // (invoiceId null, source "rucno"), bez obzira koliko je testova dodalo redove ili kojim redosledom
      // su išli. Bezbedno za ostale spec fajlove: create-paid-invoice UVEK postavlja invoiceId, "Ispravi"
      // (ispraviPrihod) samo MENJA postojeće redove, nikad ne pravi nove bez fakture.
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      const rezultat = await prisma.income.deleteMany({
        where: { businessId: biznis.id, invoiceId: null, source: "rucno" },
      });
      console.log(JSON.stringify({ obrisano: rezultat.count }));
      break;
    }
    case "create-manual-income": {
      // Izvoz Knjige prihoda (Korak 9g-1, e2e/izvoz-prihoda.spec.ts) - direktan upis reda sa TAČNO
      // zadatim datumom/valutom/kursom (potrebno za granice kvartala/meseca, mešovite devizne/dinarske
      // redove i "bez fakture", što create-paid-invoice ne ume da zada precizno). "kind" podrazumevano
      // "devizni" (zadatak ne traži dinarski podrazumevano - svaki pozivač ga zadaje eksplicitno gde
      // treba).
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      let clientId: string | null = null;
      if (argumenti.klijent) {
        const klijent = await prisma.client.findFirstOrThrow({
          where: {
            businessId: biznis.id,
            name: { contains: argumenti.klijent as string },
          },
        });
        clientId = klijent.id;
      }
      const prihod = await prisma.income.create({
        data: {
          businessId: biznis.id,
          clientId,
          date: new Date(argumenti.datum as string),
          currency: argumenti.valuta as string,
          amount: argumenti.iznos as number,
          rate: (argumenti.kurs as number | undefined) ?? null,
          amountRsd: (argumenti.iznosRsd as number | undefined) ?? null,
          kind: (argumenti.kind as string) ?? "devizni",
          source: "rucno",
          description: (argumenti.opis as string | undefined) ?? null,
        },
      });
      console.log(JSON.stringify({ id: prihod.id }));
      break;
    }
    case "delete-income": {
      await prisma.income.deleteMany({ where: { id: argumenti.id } });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "create-manual-incomes-bulk": {
      // PDF izvoz, "mnogo redova" (Korak 9g-2, e2e/izvoz-prihoda.spec.ts) - createMany umesto 80+
      // odvojenih create-manual-income poziva (svaki je sopstven tsx proces, previše sporo). Vraća samo
      // broj, ne ID-jeve (Prisma createMany na postgres ih ne vraća) - čišćenje ide preko "opis" prefiksa
      // (delete-manual-incomes-sa-opisom), ne preko ID liste.
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      const redovi = argumenti.redovi as Array<{
        datum: string;
        valuta: string;
        iznos: number;
        kurs?: number;
        iznosRsd?: number;
        kind?: string;
        opis?: string;
      }>;
      await prisma.income.createMany({
        data: redovi.map((r) => ({
          businessId: biznis.id,
          date: new Date(r.datum),
          currency: r.valuta,
          amount: r.iznos,
          rate: r.kurs ?? null,
          amountRsd: r.iznosRsd ?? null,
          kind: r.kind ?? "devizni",
          source: "rucno",
          description: r.opis ?? null,
        })),
      });
      console.log(JSON.stringify({ ok: true, broj: redovi.length }));
      break;
    }
    case "delete-manual-incomes-sa-opisom": {
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      const rezultat = await prisma.income.deleteMany({
        where: {
          businessId: biznis.id,
          description: { startsWith: argumenti.prefiks as string },
        },
      });
      console.log(JSON.stringify({ obrisano: rezultat.count }));
      break;
    }
    case "get-tax-decision": {
      // Čitanje za proveru u testu (e2e/porez-unos.spec.ts) - null ako za tu godinu ne postoji.
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      const resenje = await prisma.taxDecision.findUnique({
        where: { businessId_year: { businessId: biznis.id, year: argumenti.godina as number } },
        include: { obligations: true },
      });
      console.log(JSON.stringify(resenje));
      break;
    }
    case "delete-tax-decisions": {
      // Čišćenje za e2e/porez-unos.spec.ts (Korak 10b-1) - briše SVA rešenja "E2E Probna Firma" (ovaj
      // spec fajl je jedini koji danas dodiruje tax_decision/tax_obligation za nju).
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      const rezultat = await prisma.taxDecision.deleteMany({
        where: { businessId: biznis.id },
      });
      console.log(JSON.stringify({ obrisano: rezultat.count }));
      break;
    }
    case "create-tax-decision-za-firmu": {
      // Provera izolacije (Korak 10b-1) - pravi rešenje DIREKTNO za businessId koji je create-other-
      // business već vratio (ne za "E2E Probna Firma"), da e2e/porez-unos.spec.ts proveri da se ono ne
      // vidi/ne menja sa naloga probne firme. delete-other-business (cascade) ga i čisti.
      const resenje = await prisma.taxDecision.create({
        data: {
          businessId: argumenti.businessId as string,
          year: argumenti.godina as number,
          source: "rucno",
          obligations: {
            create: [
              { kind: "porez", monthlyAmount: 111 },
              { kind: "pio", monthlyAmount: 222 },
              { kind: "zdravstveno", monthlyAmount: 333 },
              { kind: "nezaposlenost", monthlyAmount: 444 },
            ],
          },
        },
      });
      console.log(JSON.stringify({ id: resenje.id }));
      break;
    }
    case "create-tax-decision": {
      // Glavni ekran /porez (Korak 10b-2, e2e/porez-pregled.spec.ts) - rešenje za "E2E Probna Firma" sa
      // istim iznosima kao porez-unos.spec.ts ("uspešno čuvanje") - ukupno 22.929,60 din, isti broj kao
      // primer u samom frejmu PorH/PhPorH, lak za proveru u testu.
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      const resenje = await prisma.taxDecision.create({
        data: {
          businessId: biznis.id,
          year: argumenti.godina as number,
          source: "rucno",
          obligations: {
            create: [
              { kind: "porez", monthlyAmount: 495_000 },
              { kind: "pio", monthlyAmount: 1_231_128 },
              { kind: "zdravstveno", monthlyAmount: 528_359 },
              { kind: "nezaposlenost", monthlyAmount: 38_473 },
            ],
          },
        },
      });
      console.log(JSON.stringify({ id: resenje.id }));
      break;
    }
    case "mark-tax-month-paid": {
      // Korak 10b-3 (e2e/porez-pregled.spec.ts) - forsira da "sledeća uplata" preskoči TEKUĆI mesec
      // (sledeciMeseciZaPlacanje ide SAMO unapred, nikad unazad) da bi test za "Treba platiti" (rok u
      // budućnosti) bio pouzdan bez obzira kog dana se paket pokreće - markira sva 4 TaxObligation reda
      // "E2E Probna Firma" kao plaćena za dati mesec/godinu.
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      const obligacije = await prisma.taxObligation.findMany({
        where: { decision: { businessId: biznis.id, year: argumenti.godina as number } },
      });
      for (const o of obligacije) {
        await prisma.taxPayment.create({
          data: {
            businessId: biznis.id,
            obligationId: o.id,
            year: argumenti.godina as number,
            month: argumenti.mesec as number,
            status: "placeno",
            paidDate: new Date(),
            method: "rucno",
          },
        });
      }
      console.log(JSON.stringify({ placeno: obligacije.length }));
      break;
    }
    case "get-tax-payments": {
      // Čitanje za proveru u testu (ispravka 10f-3b, dijalog "Označi kao plaćeno") - vraća paidDate za
      // svaku stavku datog meseca, da test potvrdi da je UPISAN BAŠ datum iz dijaloga (ne "sada").
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      const uplate = await prisma.taxPayment.findMany({
        where: { businessId: biznis.id, year: argumenti.godina as number, month: argumenti.mesec as number },
        select: { status: true, paidDate: true },
      });
      console.log(JSON.stringify(uplate));
      break;
    }
    case "create-tax-decision-sa-kontaktom": {
      // Plaćanje za mesec (Korak 10c-2, e2e/porez-placanje.spec.ts) - isti iznosi kao "create-tax-
      // decision", ali sa računom primaoca/pozivom na broj za SAMO dve od četiri stavke (porez,
      // zdravstveno) - preostale dve (pio, nezaposlenost) namerno ostaju bez podataka, za test linka
      // "Dodaj podatke".
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      const resenje = await prisma.taxDecision.create({
        data: {
          businessId: biznis.id,
          year: argumenti.godina as number,
          source: "rucno",
          obligations: {
            create: [
              {
                kind: "porez",
                monthlyAmount: 495_000,
                recipientAccount: "84071112284347",
                referenceNumber: "97 11-2026-0481",
              },
              { kind: "pio", monthlyAmount: 1_231_128 },
              {
                kind: "zdravstveno",
                monthlyAmount: 528_359,
                recipientAccount: "84072131184319",
                referenceNumber: "97 13-2026-0481",
              },
              { kind: "nezaposlenost", monthlyAmount: 38_473 },
            ],
          },
        },
      });
      console.log(JSON.stringify({ id: resenje.id }));
      break;
    }
    case "create-tax-decision-dug-poziv": {
      // Poziv na broj (Korak 10c-4, e2e/porez-placanje.spec.ts) - DUGAČAK poziv na broj (model 97,
      // kontrolni broj ISPRAVAN - isti primer potvrđen direktno NBS IPS QR validatorom u Koraku 10c-3)
      // za stavku "porez", da reprodukuje slučaj gde poziv ne staje pored QR-a na telefonu (kraći primer
      // "97 11-2026-0481", korišćen drugde, nikad nije ni probao da se slomi u red).
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      const resenje = await prisma.taxDecision.create({
        data: {
          businessId: biznis.id,
          year: argumenti.godina as number,
          source: "rucno",
          obligations: {
            create: [
              {
                kind: "porez",
                monthlyAmount: 495_000,
                recipientAccount: "84071112284347",
                referenceNumber: "97 2322690000007108682",
              },
              { kind: "pio", monthlyAmount: 1_231_128 },
              { kind: "zdravstveno", monthlyAmount: 528_359 },
              { kind: "nezaposlenost", monthlyAmount: 38_473 },
            ],
          },
        },
      });
      console.log(JSON.stringify({ id: resenje.id }));
      break;
    }
    case "mark-tax-obligations-paid": {
      // Plaćanje za mesec (Korak 10c-2) - markira SAMO navedene vrste (argumenti.vrste, niz stringova)
      // kao plaćene za dati mesec/godinu - za test "prelazak na sledeći mesec posle ČETVRTE plaćene"
      // (markiraju se prve 3 ovde, četvrta se plaća preko UI-a u samom testu).
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      const vrste = argumenti.vrste as string[];
      const obligacije = await prisma.taxObligation.findMany({
        where: {
          decision: { businessId: biznis.id, year: argumenti.godina as number },
          kind: { in: vrste },
        },
      });
      for (const o of obligacije) {
        await prisma.taxPayment.create({
          data: {
            businessId: biznis.id,
            obligationId: o.id,
            year: argumenti.godina as number,
            month: argumenti.mesec as number,
            status: "placeno",
            paidDate: new Date(),
            method: "rucno",
          },
        });
      }
      console.log(JSON.stringify({ placeno: obligacije.length }));
      break;
    }
    case "get-latest-tax-document-upload": {
      // Čitanje za proveru u testu (e2e/porez-dodaj-resenje.spec.ts, Korak 10e-1) - poslednji upload za
      // "E2E Probna Firma", null ako nijedan ne postoji.
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      const upload = await prisma.taxDocumentUpload.findFirst({
        where: { businessId: biznis.id },
        orderBy: { createdAt: "desc" },
      });
      console.log(JSON.stringify(upload));
      break;
    }
    case "create-tax-document-upload": {
      // Korak 10e-7c: pravi DODATAN red direktno u bazi (simulira drugi otpremljen fajl) - ekran provere
      // u ovom koraku nema način da otpremi drugi fajl dok je već prikazan (to je Korak 10e-7d), isti
      // princip kao set-latest-upload-parsed-result (direktan upis stanja koje UI sam ne pokazuje kako
      // da izazove). storageKey je izmišljen (nema stvarnog fajla na disku) - dovoljno za proveru
      // spajanja/čuvanja, fileStorage.delete ignoriše nepostojeći fajl (rm sa force:true).
      // Korak 10e-8: opciono businessId (podrazumevano "E2E Probna Firma") - koristi se za pravljenje
      // potvrđenog dokumenta TUĐE firme (ruta /api/porez/dokumenti/[id] vraća 404 za njega).
      const biznis = argumenti.businessId
        ? { id: argumenti.businessId as string }
        : await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      const upload = await prisma.taxDocumentUpload.create({
        data: {
          businessId: biznis.id,
          storageKey: `${randomUUID()}.pdf`,
          fileName: argumenti.fileName as string,
          mimeType: "application/pdf",
          sizeBytes: 100,
          // Korak 10e-7e: opciono status (podrazumevano "procitano", nepromenjeno) - "ucitano" za testove
          // čišćenja napuštenih otpremanja, da taj red NE postane "najnoviji nepotvrđen" (ucitajStanjeDodajResenje
          // gleda samo procitano/pogresna_firma) i ne blokira zonu za prevlačenje na /porez/dodaj-resenje.
          status: (argumenti.status as string) ?? "procitano",
          parsedResult: argumenti.parsedResult as object,
          createdAt: argumenti.createdAt ? new Date(argumenti.createdAt as string) : undefined,
          // Korak 10e-10: opciono izvor (podrazumevano "aplikacija", isto kao šema) - "mejl" za
          // e2e/porez-pregled.spec.ts (obaveštenje "Rešenje je stiglo mejlom").
          izvor: (argumenti.izvor as string) ?? undefined,
        },
      });
      console.log(JSON.stringify({ id: upload.id }));
      break;
    }
    case "list-tax-document-uploads": {
      // Korak 10e-7c: provera da čuvanje spojenog stanja zatvori SVE uključene uploade (ne samo onaj
      // čiji je id poslat sa klijenta) - e2e/porez-dodaj-resenje.spec.ts, scenario "otpremi porez pa
      // doprinose". Korak 10e-8: vrstaDokumenta/potvrdjenoDatum/decisionId dodati radi provere kartice
      // Rešenje (e2e/porez-pregled.spec.ts).
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      const uploadi = await prisma.taxDocumentUpload.findMany({
        where: { businessId: biznis.id },
        select: {
          id: true,
          fileName: true,
          status: true,
          decisionId: true,
          vrstaDokumenta: true,
          potvrdjenoDatum: true,
        },
        orderBy: { createdAt: "desc" },
      });
      console.log(JSON.stringify(uploadi));
      break;
    }
    case "delete-tax-document-uploads": {
      // Čišćenje za e2e/porez-dodaj-resenje.spec.ts - briše SAMO redove (ne i fajlove sa diska - test
      // folder je izolovan, scripts/e2e-server.ts/UPLOAD_DIR_TEST, i ionako nestaje/preskače se).
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      const rezultat = await prisma.taxDocumentUpload.deleteMany({
        where: { businessId: biznis.id },
      });
      console.log(JSON.stringify({ obrisano: rezultat.count }));
      break;
    }
    case "set-latest-upload-parsed-result": {
      // Ekran provere (Korak 10e-3, e2e/porez-dodaj-resenje.spec.ts) - menja parsedResult POSLEDNJEG
      // uploada "E2E Probna Firma" (status ostaje "procitano") na tačno ono što test treba (potpuno ili
      // namerno nepotpuno) - NE dira čitač (lažni servis uvek vraća ISTI, nepotpun kanonski odgovor), isti
      // princip kao mark-tax-month-paid (direktan upis stanja koje UI sam ne pokazuje kako da izazove).
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      const upload = await prisma.taxDocumentUpload.findFirstOrThrow({
        where: { businessId: biznis.id },
        orderBy: { createdAt: "desc" },
      });
      await prisma.taxDocumentUpload.update({
        where: { id: upload.id },
        data: { parsedResult: argumenti.parsedResult as object },
      });
      console.log(JSON.stringify({ id: upload.id }));
      break;
    }
    case "create-notification-rok-poreza": {
      // Zvonce (Korak 10e-13, e2e/zvonce.spec.ts) - poziva STVARNU generator funkciju (ne rekonstruiše
      // njenu logiku ovde), sa "danas" = tačan rok rešenja napravljenog za "E2E Probna Firma"
      // (create-tax-decision/create-tax-decision-za-firmu u istom testu) - "sledeca uplata" (prvi
      // neplaćen mesec) tad UVEK pogađa baš taj mesec, nezavisno od stvarnog kalendarskog datuma kad se
      // paket pokreće (isti princip kao "GODINA = new Date().getFullYear()" u ostalim e2e testovima, ali
      // bez zavisnosti od toga da rok PADA na stvaran "danas").
      const { azurirajPodsetnikeZaKorisnika } = await import("../src/lib/obavestenja-db");
      const { rokPoreza } = await import("../src/lib/porez-rokovi");
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
        include: { owner: true },
      });
      const godina = argumenti.godina as number;
      const mesec = argumenti.mesec as number;
      const rok = rokPoreza(`${godina}-${String(mesec).padStart(2, "0")}`);
      await azurirajPodsetnikeZaKorisnika(biznis.ownerId, rok);
      console.log(JSON.stringify({ rok: rok.toISOString() }));
      break;
    }
    case "azuriraj-podsetnike": {
      // Panel "Podsetnici" (Korak 10f-4, ispravka, e2e/kalendar-podsetnici.spec.ts) - poziva STVARNU
      // generator funkciju za proizvoljan "danas" (ne samo tačan rok rešenja kao
      // "create-notification-rok-poreza" iznad) - potrebno da se generator pozove VIŠE PUTA za različite
      // dane (7/3/na dan) NAKON što je korisnik promenio podešavanja preko UI-a u istom testu.
      const { azurirajPodsetnikeZaKorisnika } = await import("../src/lib/obavestenja-db");
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
        include: { owner: true },
      });
      await azurirajPodsetnikeZaKorisnika(biznis.ownerId, new Date(argumenti.danasIso as string));
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "delete-notifications": {
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
      });
      await prisma.notification.deleteMany({ where: { businessId: biznis.id } });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "create-invoice-poslata": {
      // Kalendar (Korak 10f-1, e2e/kalendar.spec.ts) - poziva STVARNU funkciju (createInvoiceWithHistory,
      // ne ručni prisma.invoice.create) da broj/istorija/items budu isti kao kad aplikacija stvarno pošalje
      // fakturu. "klijent" je deo imena klijenta (contains) - "Acme" ili "Dinarska" iz glavnog e2e seed-a.
      const { createInvoiceWithHistory } = await import("../src/lib/invoices");
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      const klijent = await prisma.client.findFirstOrThrow({
        where: { businessId: biznis.id, name: { contains: argumenti.klijent as string } },
      });
      const faktura = await createInvoiceWithHistory(biznis.id, {
        clientId: klijent.id,
        currency: argumenti.valuta as string,
        lang: "sr",
        issueDate: new Date(argumenti.issueDateIso as string),
        dueDays: argumenti.dueDays as number,
        items: [{ desc: "Usluga", qty: 1, price: argumenti.cenaPara as number }],
        status: "poslata",
        sentAt: new Date(argumenti.issueDateIso as string),
      });
      console.log(JSON.stringify({ id: faktura.id, broj: faktura.number }));
      break;
    }
    case "create-recurring-aktivna": {
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      const klijent = await prisma.client.findFirstOrThrow({
        where: { businessId: biznis.id, name: { contains: argumenti.klijent as string } },
      });
      const ponavljajuca = await prisma.recurringInvoice.create({
        data: {
          businessId: biznis.id,
          clientId: klijent.id,
          amount: argumenti.cenaPara as number,
          dayOfMonth: new Date(argumenti.nextDateIso as string).getUTCDate(),
          startDate: new Date(argumenti.nextDateIso as string),
          nextDate: new Date(argumenti.nextDateIso as string),
          status: "aktivna",
        },
      });
      console.log(JSON.stringify({ id: ponavljajuca.id }));
      break;
    }
    case "postavi-nacin-placanja": {
      // Kalendar (Korak 10f-2, e2e/kalendar-detalji.spec.ts) - "trajni nalog" varijanta Kl4/PhKl4 drawer-a
      // (bez QR kartice/dugmeta "Označi kao plaćeno") - menja POSTOJEĆE rešenje "E2E Probna Firma" za datu
      // godinu (mora biti već napravljeno, npr. create-tax-decision-sa-kontaktom).
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      await prisma.taxDecision.update({
        where: { businessId_year: { businessId: biznis.id, year: argumenti.godina as number } },
        data: { paymentMode: argumenti.nacin as string },
      });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "delete-pocetna-raspored": {
      // Čisti sačuvani raspored sekcija Početne v2 (panel "Prilagodi početnu") posle testova koji ga
      // menjaju - sledeći testovi (i druge spec datoteke u istom serijalu) očekuju podrazumevani raspored.
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      await prisma.pocetnaRaspored.deleteMany({ where: { userId: biznis.ownerId } });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "kalendar-cisti": {
      // Korak 10f-3: e2e/kalendar-placanje.spec.ts sad označava fakture KAO PLAĆENE preko stvarnog
      // markInvoicePaid toka (Income.invoiceId je onDelete:SetNull, NE Cascade - brisanje same fakture
      // NE briše njen Income red, koji bi inače zauvek ostao i kvario zbirove u
      // e2e/knjiga-prihoda.spec.ts, čiji fixture komentar izričito pretpostavlja da NIJEDAN drugi fajl u
      // paketu ne pravi "placena" fakturu). Zato se Income redovi OVDE brišu eksplicitno, pre fakture.
      // Korak 10f-4: isto za Notification - kalendar-placanje.spec.ts (test "zvonce: ...") namerno pravi
      // podsetnik i NAMERNO ga ne briše u TOM testu (proverava "obaveštenje ostaje u istoriji"), ali bi bez
      // brisanja ovde zauvek ostao i kvario e2e/kalendar-podsetnici.spec.ts-ovu proveru "zvonce je prazno".
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      await prisma.income.deleteMany({ where: { businessId: biznis.id } });
      await prisma.notification.deleteMany({ where: { businessId: biznis.id } });
      await prisma.invoice.deleteMany({ where: { businessId: biznis.id } });
      await prisma.recurringInvoice.deleteMany({ where: { businessId: biznis.id } });
      await prisma.taxDecision.deleteMany({ where: { businessId: biznis.id } });
      // Korak 10f-6: CalendarEvent.businessId ima onDelete:Cascade OD Business, ali "kalendar-cisti" ne
      // briše Business sam (red se reuse-uje između testova) - kaskada se zato NE pokreće, isti razlog kao
      // Income/Notification/Invoice/RecurringInvoice/TaxDecision iznad, koji iz istog razloga imaju
      // sopstveno explicit brisanje.
      await prisma.calendarEvent.deleteMany({ where: { businessId: biznis.id } });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "create-calendar-event": {
      // Korak 10f-6 (Playwright fixture) - pravi "Moj događaj" DIREKTNO (ne preko UI-a), isti princip kao
      // ostale "create-*" komande. "datum" je "YYYY-MM-DD" (isti oblik kao danKljuc), čuva se kao
      // kalendarski dan (UTC ponoć, @db.Date).
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      const [g, m, d] = (argumenti.datum as string).split("-").map(Number);
      const dogadjaj = await prisma.calendarEvent.create({
        data: {
          businessId: biznis.id,
          naslov: argumenti.naslov as string,
          datum: new Date(Date.UTC(g, m - 1, d)),
          napomena: (argumenti.napomena as string | undefined) ?? null,
        },
      });
      console.log(JSON.stringify({ id: dogadjaj.id }));
      break;
    }
    case "get-calendar-events": {
      // Korak 10f-6 (Playwright fixture) - čita sve "Moj događaj" redove firme, da test provери
      // broj/sadržaj bez da gaña preko UI-a.
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      const dogadjaji = await prisma.calendarEvent.findMany({ where: { businessId: biznis.id } });
      console.log(JSON.stringify(dogadjaji));
      break;
    }
    case "get-e2e-firma-inbound": {
      // Korak 10e-9 (e2e/prijem-mejla.spec.ts) - adresa za prijem i mejl vlasnika "E2E Probna Firma",
      // da test sâm sastavi "to"/"from" bez hardkodovanja (isti princip kao ostale e2e-db komande).
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
        include: { owner: true },
      });
      console.log(
        JSON.stringify({
          inboundSlug: biznis.inboundSlug,
          inboundCode: biznis.inboundCode,
          vlasnikEmail: biznis.owner.email,
        }),
      );
      break;
    }
    case "set-notification-rokovi-push": {
      // Panel "Podsetnici" (Korak 10f-4, e2e/kalendar-podsetnici.spec.ts) - postavlja NotificationSettings
      // DIREKTNO (ne preko UI-a), da test pouzdano krene sa poznatim početnim stanjem (upsert - red
      // možda još ne postoji, isti princip kao getNotificationSettings). "vrednost" (rokoviPush) je
      // obavezan (ime komande iz 10f-4, pre ispravke), "sedamDana"/"triDana"/"naDan" opcioni (ispravka -
      // polja po ponudi, migracija korak_10f4_rokovi_po_ponudi) - izostavljeni ostaju nepromenjeni/
      // podrazumevani.
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      const vrednost = argumenti.vrednost as boolean;
      const podaci: Record<string, boolean> = { rokoviPush: vrednost };
      if (typeof argumenti.sedamDana === "boolean") podaci.rokoviSedamDana = argumenti.sedamDana;
      if (typeof argumenti.triDana === "boolean") podaci.rokoviTriDana = argumenti.triDana;
      if (typeof argumenti.naDan === "boolean") podaci.rokoviNaDan = argumenti.naDan;
      await prisma.notificationSettings.upsert({
        where: { userId: biznis.ownerId },
        create: { userId: biznis.ownerId, ...podaci },
        update: podaci,
      });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "get-notification-rokovi-push": {
      // Panel "Podsetnici" (Korak 10f-4) - čita NAKON "Sačuvaj" u testu, da potvrdi da je UI stvarno
      // upisao u bazu (ne samo da je panel zatvoren/UI izgleda ispravno). Vraća i polja po ponudi
      // (ispravka) - isti red, isti upit, bez razloga za posebnu komandu.
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      const postavke = await prisma.notificationSettings.findUnique({ where: { userId: biznis.ownerId } });
      console.log(
        JSON.stringify({
          rokoviPush: postavke?.rokoviPush ?? null,
          rokoviSedamDana: postavke?.rokoviSedamDana ?? null,
          rokoviTriDana: postavke?.rokoviTriDana ?? null,
          rokoviNaDan: postavke?.rokoviNaDan ?? null,
        }),
      );
      break;
    }
    case "mejlovi-cisti": {
      // Korak "Mejlovi banke 1" (e2e/mejlovi-banke*.spec.ts) - BankEmailAttachment ima onDelete:Cascade OD
      // BankEmail, ali BankEmail sam ima onDelete:Cascade OD Business, koji se (isto kao kalendar-cisti) ne
      // briše između testova - zato explicit brisanje ovde, isti princip kao "kalendar-cisti".
      // Korak 6a (e2e/mejlovi-banke-podesavanja.spec.ts): ISTO mesto resetuje i podešavanja slanja (Business
      // autoSendMode/fxMode/fxSellPercent) na podrazumevano, da ne bi "procurela" u sledeći test u ovom
      // fajlu ili u bilo koji drugi mejlovi-banke test koji poziva ovu istu funkciju.
      // Korak 6b: autoSendOdlukaDonetaAt se OVDE resetuje na "VEĆ doneta" (ne null) - ovo je opšte čišćenje
      // koje koriste SVI mejlovi-banke testovi (lista/detalj/prijem/odobri/pomoc/vizuelno), od kojih nijedan
      // ne očekuje prozor "Kako da obrađujem mejlove banke?" da iskoči na /mejlovi-banke. Samo
      // e2e/mejlovi-banke-odluka.spec.ts namerno postavlja null preko "set-odluka-doneta" za svoje scenarije.
      // Korak 8f/8d: ISTO mesto resetuje i šifru osnova (na podrazumevanih "302") i briše red potpisa (ako
      // postoji) - isti razlog kao autoSendMode/fxMode iznad, da ne "procuri" u sledeći test.
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      await prisma.bankEmail.deleteMany({ where: { businessId: biznis.id } });
      await prisma.businessSignature.deleteMany({ where: { businessId: biznis.id } });
      await prisma.business.update({
        where: { id: biznis.id },
        data: {
          autoSendMode: "ask",
          fxMode: "proknjizi",
          fxSellPercent: null,
          autoSendOdlukaDonetaAt: new Date(),
          sifraOsnova: "302",
          // Korak 8g verifikacija (zadatak tačka 3a) - resetuje se na "već potvrđen" (isti domen koji SVI
          // mejlovi-banke testovi koriste, erstebank.rs), da postojeći testovi automatskog slanja ne
          // "procure" u zavisnost od redosleda testova u istom pokretanju (bez ovoga bi prvi uspešan ručni
          // send bilo gde u paketu trajno "otključao" automatsko slanje za sve ostale). Testovi koji baš
          // proveravaju OVAJ uslov eksplicitno pozivaju "set-confirmed-bank-domains" sa [].
          confirmedBankDomains: ["erstebank.rs"],
        },
      });
      await prisma.client.updateMany({ where: { businessId: biznis.id }, data: { autoSendMode: "nasledi" } });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "obrisi-gmail-potvrdni-kod": {
      // Korak 9j (e2e/mejlovi-banke-9j-uputstvo.spec.ts) - GmailPotvrdniKod NIJE deo opšteg "mejlovi-cisti"
      // reseta (drugi model, drugi test fajl) - poseban reset, isti princip kao "obrisi-logo-firme".
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      await prisma.gmailPotvrdniKod.deleteMany({ where: { businessId: biznis.id } });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "broj-bank-email-e2e-firma": {
      // Korak 9j (e2e/mejlovi-banke-9j-uputstvo.spec.ts) - potvrda da Gmail-ov potvrdni mejl NIKAD ne upiše
      // BankEmail red (zadatak tačka 3).
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      const broj = await prisma.bankEmail.count({ where: { businessId: biznis.id } });
      console.log(JSON.stringify({ broj }));
      break;
    }
    case "set-odluka-doneta": {
      // Korak 6b (e2e/mejlovi-banke-odluka.spec.ts) - postavlja autoSendOdlukaDonetaAt DIREKTNO (ne preko
      // prozora), nezavisno od "mejlovi-cisti" opšteg reseta (koji ga ostavlja "VEĆ doneta" - videti
      // komentar tamo). "doneta:false" -> null (prozor treba da se prikaže), "doneta:true" -> sada.
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      await prisma.business.update({
        where: { id: biznis.id },
        data: { autoSendOdlukaDonetaAt: (argumenti.doneta as boolean) ? new Date() : null },
      });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "get-podesavanja-slanja": {
      // Korak 6a (e2e/mejlovi-banke-podesavanja.spec.ts) - direktna provera (bez UI-a) da je "Sačuvaj"
      // stvarno upisao Business polja, ne samo da ih je UI PRIKAZAO posle reload-a.
      const a = argumenti as { businessId?: string };
      const biznis = a.businessId
        ? await prisma.business.findUniqueOrThrow({ where: { id: a.businessId } })
        : await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      console.log(
        JSON.stringify({
          autoSendMode: biznis.autoSendMode,
          fxMode: biznis.fxMode,
          fxSellPercent: biznis.fxSellPercent,
          // Korak 6b: dodato polje (postojeći pozivaoci ga ignorišu) - true/false umesto sirovog Date-a,
          // dovoljno za e2e/mejlovi-banke-odluka.spec.ts provere ("Ostavi" ne menja ostala polja, ali OVO
          // mora da postane true).
          odlukaDoneta: biznis.autoSendOdlukaDonetaAt !== null,
          // Korak 8f: dodato polje (postojeći pozivaoci ga ignorišu) - direktna provera da je "Sačuvaj"
          // upisao šifru osnova.
          sifraOsnova: biznis.sifraOsnova,
        }),
      );
      break;
    }
    case "get-potpis": {
      // Korak 8d (e2e/mejlovi-banke-podesavanja.spec.ts) - direktna provera stanja potpisa posle
      // ukucaj/nacrtaj/promeni/ukloni, bez prolaska kroz autentifikovanu rutu (koja PNG bajtove vraća samo
      // vlasniku preko kolačića sesije - nedostupno iz ovog skripta). Vraća SAMO postojanje/veličinu, ne
      // same bajtove (nema potrebe, a izbegava bilo kakvo štampanje binarnih podataka).
      const a = argumenti as { businessId?: string };
      const biznis = a.businessId
        ? await prisma.business.findUniqueOrThrow({ where: { id: a.businessId } })
        : await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      const potpis = await prisma.businessSignature.findUnique({ where: { businessId: biznis.id }, select: { png: true } });
      console.log(JSON.stringify({ postoji: potpis !== null, byteLength: potpis ? potpis.png.length : 0 }));
      break;
    }
    case "set-potpis": {
      // Korak 8d bezbednost (mejlovi-banke-podesavanja.spec.ts, "Ruta potpisa - privatnost") - direktno
      // upisuje potpis probnoj firmi preko sacuvajPotpisFirme (ista validacija kao kroz UI), brže od
      // prolaska kroz modal kad testu treba samo DA POSTOJI potpis.
      const { sacuvajPotpisFirme } = await import("../src/lib/potpis-db");
      const { createCanvas } = await import("@napi-rs/canvas");
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      const canvas = createCanvas(60, 30);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#1F2A6B";
      ctx.fillRect(4, 4, 52, 22);
      const rezultat = await sacuvajPotpisFirme(biznis.ownerId, canvas.toBuffer("image/png"));
      if (!rezultat.ok) throw new Error(rezultat.greska);
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "set-telefon": {
      // Korak 8h ISPRAVKE (zadatak tačka 5) - devizno slanje sad zahteva Business.phone (RAZLOG_NEMA_
      // POTPISA stil greške, obrasci-banke-slanje.ts); testovi koji stvarno šalju devizni priliv ovo
      // moraju da postave unapred, isti princip kao set-potpis.
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      await prisma.business.update({
        where: { id: biznis.id },
        data: { phone: typeof argumenti.telefon === "string" ? argumenti.telefon : "011/000-0000" },
      });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "create-bank-account": {
      // Korak 9i-2 ("Prodaj devize", samostalna prodaja) - direktan upis BankAccount za probnu firmu, bez
      // prolaska kroz ekran Podešavanja/računi (taj tok je van opsega ovih testova). "isDefault" za RSD
      // sledi isto pravilo kao addAccount (bank-accounts.ts) - ovde ručno, da izbegnemo dodatni import.
      const a = argumenti as {
        type: "RSD" | "devizni";
        currency: string;
        bank: string;
        number?: string;
        iban?: string;
        swift?: string;
        isDefault?: boolean;
        zapamcenaAdresaZaProdajuDeviza?: string | null;
      };
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      if (a.isDefault) {
        await prisma.bankAccount.updateMany({
          where: { businessId: biznis.id, currency: a.currency },
          data: { isDefault: false },
        });
      }
      const racun = await prisma.bankAccount.create({
        data: {
          businessId: biznis.id,
          type: a.type,
          currency: a.currency,
          bank: a.bank,
          number: a.type === "RSD" ? (a.number ?? null) : null,
          iban: a.type === "devizni" ? (a.iban ?? null) : null,
          swift: a.type === "devizni" ? (a.swift ?? null) : null,
          isDefault: a.isDefault ?? false,
          zapamcenaAdresaZaProdajuDeviza: a.zapamcenaAdresaZaProdajuDeviza ?? null,
        },
      });
      console.log(JSON.stringify({ id: racun.id }));
      break;
    }
    case "get-bank-account": {
      // Korak 9i-2 (e2e/mejlovi-banke-prodaj-devize.spec.ts) - čita BankAccount red direktno, da test
      // proveri da je zapamcenaAdresaZaProdajuDeviza ažurirana posle slanja (isti princip kao "get-bank-email").
      const racun = await prisma.bankAccount.findUniqueOrThrow({ where: { id: argumenti.id as string } });
      console.log(JSON.stringify({ zapamcenaAdresaZaProdajuDeviza: racun.zapamcenaAdresaZaProdajuDeviza }));
      break;
    }
    case "delete-all-bank-accounts": {
      // Korak 9i-2 - čišćenje između testova koji prave devizne/dinarske račune (BankAccount nije deo
      // opšteg "mejlovi-cisti" reseta - taj resetuje samo BankEmail/podešavanja slanja). FxProdaja ima
      // bankAccountId onDelete:SetNull, pa se ovde eksplicitno briše i ona (po businessId), da redovi ne
      // "procure" u sledeći test preko count-fx-prodaja.
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      await prisma.fxProdaja.deleteMany({ where: { businessId: biznis.id } });
      await prisma.bankAccount.deleteMany({ where: { businessId: biznis.id } });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "get-logo-firme": {
      // "Popravka: ne radi otpremanje slike" - proverava da li je logo stvarno sačuvan za probnu firmu
      // (test ne čita UI sliku, pita bazu direktno - isto kao "get-podesavanja-slanja").
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      const logo = await prisma.businessLogo.findUnique({
        where: { businessId: biznis.id },
        select: { mimeType: true },
      });
      console.log(JSON.stringify({ postoji: !!logo, mimeType: logo?.mimeType ?? null }));
      break;
    }
    case "obrisi-logo-firme": {
      // Resetuje logo probne firme pre svakog testa - logo NIJE deo "mejlovi-cisti" (druga domena, Profil i
      // firma/onboarding, ne Mejlovi banke), zato poseban reset.
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      await prisma.businessLogo.deleteMany({ where: { businessId: biznis.id } });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "postavi-onboarding-korak2": {
      // "Popravka: ne radi otpremanje slike" - privremeno vraća probnu firmu na Korak 2 onboardinga (gde
      // je DRUGA kopija istog dropzone bloka) da test stvarno vidi /onboarding Step2Form, NE direktno upisuje
      // u Business (isti princip kao zadatak: "kroz postojeći tok", ovde je tok sâmo stanje koraka).
      // Vraća se nazad preko "zavrsi-onboarding" na kraju testa - ostali testovi očekuju onboarding završen.
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      await prisma.business.update({
        where: { id: biznis.id },
        data: { onboardingStep: 2, onboardingCompletedAt: null },
      });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "zavrsi-onboarding": {
      const { finishOnboarding } = await import("../src/lib/business");
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      await finishOnboarding(biznis.ownerId);
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "resetuj-prvi-ulaz": {
      // "Prvi ulaz" (onboarding deo 1/2) - vraća probnu firmu na nezavršen tok (podrazumevano Korak 1,
      // ili argumenti.korak ako je dat - npr. za test osvežavanja na Koraku 2) da test stvarno vidi
      // /prvi-ulaz, NE direktno dovršen tok iz e2e-seed.ts. Vraća se preko "zavrsi-prvi-ulaz" na kraju
      // testa - isti obrazac kao "postavi-onboarding-korak2"/"zavrsi-onboarding" iznad.
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      await prisma.business.update({
        where: { id: biznis.id },
        data: {
          prviUlazKorak: (argumenti.korak as number | undefined) ?? 1,
          prviUlazCompletedAt: null,
          prviUlazUvozPodataka: null,
        },
      });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "zavrsi-prvi-ulaz": {
      const { finishPrviUlaz } = await import("../src/lib/business");
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      await finishPrviUlaz(biznis.ownerId);
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "create-other-user": {
      // Drugi korisnik/firma SA POZNATOM lozinkom (za razliku od "create-other-business", čija se lozinka
      // odmah odbacuje) - treba kad test mora STVARNO da se uloguje kao taj korisnik u novom browser
      // kontekstu (mejlovi-banke-podesavanja.spec.ts, "Ruta potpisa - privatnost": provera da GET
      // /api/mejlovi-banke/potpis ne vraća potpis TUĐE firme). Namerno BEZ potpisa - test proverava da
      // ruta vrati 404 (sopstveni potpis ne postoji), ne potpis probne firme.
      const { randomBytes } = await import("node:crypto");
      const { auth } = await import("../src/lib/auth");
      const { saveOnboardingStep1, saveOnboardingStep2, finishOnboarding, finishPrviUlaz } = await import(
        "../src/lib/business"
      );
      const sufiks = randomBytes(6).toString("hex");
      const email = `e2e-drugi-korisnik-${sufiks}@aik-test.local`;
      const password = `E2e-${randomBytes(9).toString("hex")}`;
      await auth.api.signUpEmail({
        body: { name: "Drugi Probni Korisnik", email, password },
        headers: new Headers(),
        asResponse: false,
      });
      const korisnik = await prisma.user.findUniqueOrThrow({ where: { email } });
      await prisma.user.update({ where: { id: korisnik.id }, data: { emailVerified: true } });
      await saveOnboardingStep1(korisnik.id, {
        ownerName: "Drugi Probni",
        name: "Druga Probna Firma Login (E2E)",
        pib: `E2E${sufiks}`.slice(0, 9),
        mb: `E2E${sufiks}`.slice(0, 8),
        delatnostCode: "62.10",
        delatnostName: "Računarsko programiranje",
        regDate: new Date("2024-01-01"),
      });
      await saveOnboardingStep2(korisnik.id, { street: "Druga 3", city: "Novi Sad", zip: "21000" });
      await finishOnboarding(korisnik.id);
      // Testovi koji koriste ovaj nalog se STVARNO loguju kroz UI i očekuju da stignu na /pocetna - bez
      // ovoga, novi nalog (nepokriven migracijom) bi bio preusmeren na "Prvi ulaz" (isti princip kao
      // scripts/e2e-seed.ts).
      await finishPrviUlaz(korisnik.id);
      console.log(JSON.stringify({ userId: korisnik.id, email, password }));
      break;
    }
    case "get-client-autosend": {
      // Korak 6a - sirova vrednost Client.autoSendMode ("nasledi"/"ask"/"auto"), ISTA svrha kao
      // "get-podesavanja-slanja" ali za izuzetke po klijentu.
      const klijent = await prisma.client.findUniqueOrThrow({ where: { id: argumenti.id as string } });
      console.log(JSON.stringify({ autoSendMode: klijent.autoSendMode }));
      break;
    }
    case "set-podesavanja-slanja": {
      // Korak 6c dopuna (e2e/mejlovi-banke-auto-slanje.spec.ts) - DIREKTAN upis Business.autoSendMode/
      // fxMode/fxSellPercent, bez prolaska kroz prozor Mb9/ekran Mb8 (ti tokovi su već pokriveni u
      // mejlovi-banke-odluka.spec.ts/mejlovi-banke-podesavanja.spec.ts) - ovde test samo priprema stanje
      // pre STVARNOG prijema mejla (api/prijem-mejla).
      const a = argumenti as {
        businessId?: string;
        autoSendMode: string;
        fxMode: string;
        fxSellPercent?: number | null;
      };
      const biznis = a.businessId
        ? { id: a.businessId }
        : await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      await prisma.business.update({
        where: { id: biznis.id },
        data: { autoSendMode: a.autoSendMode, fxMode: a.fxMode, fxSellPercent: a.fxSellPercent ?? null },
      });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "set-client-autosend": {
      // Korak 6c dopuna - DIREKTAN upis Client.autoSendMode (izuzetak po klijentu), isto obrazloženje kao
      // "set-podesavanja-slanja" iznad. "clientName" je "contains" (isti princip kao "create-bank-email"
      // clientName), "clientId" kad test već ima tačan id.
      const a = argumenti as { businessId?: string; clientId?: string; clientName?: string; autoSendMode: string };
      const biznis = a.businessId
        ? { id: a.businessId }
        : await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      const klijent = a.clientId
        ? { id: a.clientId }
        : await prisma.client.findFirstOrThrow({ where: { businessId: biznis.id, name: { contains: a.clientName } } });
      await prisma.client.update({ where: { id: klijent.id }, data: { autoSendMode: a.autoSendMode } });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "set-confirmed-bank-domains": {
      // Korak 8g verifikacija (zadatak tačka 3a) - DIREKTAN upis Business.confirmedBankDomains, isti
      // princip kao "set-podesavanja-slanja" iznad. "mejlovi-cisti" ga podrazumevano resetuje na
      // ["erstebank.rs"] (već potvrđen) - ovo je za testove koji baš proveravaju samu proveru domena
      // (prazna lista = "nikad viđen", drugi domen = "potvrđen, ali ne ovaj").
      const a = argumenti as { businessId?: string; domains: string[] };
      const biznis = a.businessId
        ? { id: a.businessId }
        : await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      await prisma.business.update({ where: { id: biznis.id }, data: { confirmedBankDomains: a.domains } });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "count-poslato-automatski": {
      // Korak 6c dopuna - brojač za scenario "istovremena dva poziva" (banci ode tačno jednom) i za pripremu
      // scenarija "limit 10/sat" (klizeći prozor po sentAt, isti princip kao brojMejlovaBankeUPoslednjemSatu
      // u mejl-banke-auto-slanje-db.ts).
      const a = argumenti as { businessId?: string };
      const biznis = a.businessId
        ? { id: a.businessId }
        : await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      const broj = await prisma.bankEmail.count({ where: { businessId: biznis.id, status: "poslato_automatski" } });
      console.log(JSON.stringify({ broj }));
      break;
    }
    case "create-bank-email": {
      // Korak "Mejlovi banke 1" (Playwright fixture) - pravi BankEmail DIREKTNO (ne preko UI-a, "prijem
      // mejlova" ostaje nedirnut u ovom koraku), isti princip kao "create-calendar-event". "clientName"/
      // "invoiceNumber" su opcioni nazivi za pronalaženje postojećeg Client/Invoice reda (po "contains"/
      // tačnom broju), ne ID - test ne mora znati ID unapred.
      // Korak "Mejlovi banke 3": opciono "businessId" (podrazumevano "E2E Probna Firma", isti princip kao
      // "create-tax-document-upload") - pravi mejl banke za DRUGU firmu, za proveru 404 izolacije na
      // /mejlovi-banke/[id]/dokument/[vrsta] (e2e/mejlovi-banke-dokument.spec.ts).
      const a = argumenti as {
        businessId?: string;
        senderName?: string;
        senderEmail?: string;
        posiljaocNaziv?: string | null;
        subject: string;
        body?: string;
        receivedAt: string;
        kind?: string;
        amount?: number | null;
        currency?: string | null;
        clientName?: string;
        invoiceNumber?: string;
        status: string;
        replyTo?: string;
        sentAt?: string | null;
        staSamUradio?: string[];
        istorija?: { label: string; at: string }[] | null;
        fxProdatoAmount?: number | null;
        fxKurs?: number | null;
        fxDobijenoRsd?: number | null;
        attachments?: string[];
        // Korak 8h NASTAVAK 3 (zadatak tačka 1/2): kad je prosleđeno, pravi SE SINTETIČKI prilog "pravog"
        // obaveštenja banke (STVARNI bajtovi, prepoznat preko FAKE_MAPA_OBRASCA=1) uz postojeće, ime-samo
        // priloge iz "attachments" - obavezno za SVAKI test koji pravi red SA status="ceka_odobrenje" i
        // kind="priliv" (ekran odobravanja ga u suprotnom odmah prebacuje na "Treba pomoć"). Vrednost mora
        // biti JEDINSTVENA po pozivu (videti komentar na sintetickiPrilogPoznatogObavestenja).
        obrazacNatpis?: string;
      };
      const biznis = a.businessId
        ? { id: a.businessId }
        : await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      const klijent = a.clientName
        ? await prisma.client.findFirst({ where: { businessId: biznis.id, name: { contains: a.clientName } } })
        : null;
      const faktura = a.invoiceNumber
        ? await prisma.invoice.findFirst({ where: { businessId: biznis.id, number: a.invoiceNumber } })
        : null;
      const prilozi: { naziv: string; bajtovi: Uint8Array<ArrayBuffer> | null; velicina: number | null }[] = (
        a.attachments ?? []
      ).map((naziv) => ({ naziv, bajtovi: null, velicina: null }));
      if (a.obrazacNatpis) {
        const bajtovi = await sintetickiPrilogPoznatogObavestenja(a.obrazacNatpis, a.currency === "RSD");
        prilozi.push({ naziv: "obavestenje.pdf", bajtovi: new Uint8Array(bajtovi), velicina: bajtovi.length });
      }
      const mejl = await prisma.bankEmail.create({
        data: {
          businessId: biznis.id,
          senderName: a.senderName ?? "Erste Bank",
          senderEmail: a.senderEmail ?? "obavestenja@erstebank.rs",
          posiljaocNaziv: a.posiljaocNaziv ?? null,
          subject: a.subject,
          body: a.body ?? "",
          receivedAt: new Date(a.receivedAt),
          kind: a.kind ?? "priliv",
          amount: a.amount ?? null,
          currency: a.currency ?? null,
          clientId: klijent?.id ?? null,
          invoiceId: faktura?.id ?? null,
          status: a.status,
          replyTo: a.replyTo ?? "devizni.dokumenta@erstebank.rs",
          sentAt: a.sentAt ? new Date(a.sentAt) : null,
          staSamUradio: a.staSamUradio ?? [],
          istorija: a.istorija ?? undefined,
          fxProdatoAmount: a.fxProdatoAmount ?? null,
          fxKurs: a.fxKurs ?? null,
          fxDobijenoRsd: a.fxDobijenoRsd ?? null,
          attachments: prilozi.length ? { create: prilozi } : undefined,
        },
      });
      console.log(JSON.stringify({ id: mejl.id }));
      break;
    }
    case "get-bank-email": {
      // Korak "Mejlovi banke 2" (e2e/mejlovi-banke-prijem.spec.ts) - čitanje za proveru klijent/faktura
      // veze nakon STVARNOG prijema (api/prijem-mejla), koju UI u ovom koraku ne prikazuje za sve statuse.
      // Korak "Mejlovi banke 4" (e2e/mejlovi-banke-odobri.spec.ts): dodato fxProdatoAmount/istorija/sentAt
      // za provere idempotentnosti, istorije i vremena slanja posle odobravanja.
      const mejl = await prisma.bankEmail.findUniqueOrThrow({
        where: { id: argumenti.id as string },
        include: {
          client: { select: { name: true } },
          invoice: { select: { number: true } },
          // Korak "Mejlovi banke 5": prilozi odgovora banci (SAMO ime/veličina, zadatak) - dodato kao novo
          // polje, postojeći pozivaoci ga samo ignorišu.
          attachments: { select: { naziv: true, velicina: true }, orderBy: { createdAt: "asc" } },
        },
      });
      console.log(
        JSON.stringify({
          status: mejl.status,
          kind: mejl.kind,
          amount: mejl.amount,
          currency: mejl.currency,
          clientName: mejl.client?.name ?? null,
          invoiceNumber: mejl.invoice?.number ?? null,
          staSamUradio: mejl.staSamUradio,
          replyTo: mejl.replyTo,
          fxProdatoAmount: mejl.fxProdatoAmount,
          // Korak 6c dopuna (e2e/mejlovi-banke-auto-slanje.spec.ts) - oba ostaju null dok se kurs ne sazna
          // (zadatak tačka C, nije deo ovog koraka), postojeći pozivaoci ova dva polja samo ignorišu.
          fxKurs: mejl.fxKurs,
          fxDobijenoRsd: mejl.fxDobijenoRsd,
          // Korak mejlovi7c (e2e/mejlovi-banke-7c-potvrda-kursa.spec.ts) - trenutak KORISNIKOVE potvrde
          // kursa (null dok kurs nije upisan).
          fxKursZabelezenAt: mejl.fxKursZabelezenAt ? mejl.fxKursZabelezenAt.toISOString() : null,
          istorija: mejl.istorija,
          sentAt: mejl.sentAt ? mejl.sentAt.toISOString() : null,
          attachments: mejl.attachments,
        }),
      );
      break;
    }
    case "count-income-mejl-banke": {
      // Korak "Mejlovi banke 4" (e2e/mejlovi-banke-odobri.spec.ts) - broj Income redova source="mejl_banke"
      // za fakturu/klijenta ovog mejla, da se provери da "Odobri i pošalji banci" upiše prihod TAČNO
      // JEDNOM (ne dvaput ni na dupli klik/zahtev).
      const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: argumenti.id as string } });
      const broj = await prisma.income.count({
        where: {
          businessId: mejl.businessId,
          source: "mejl_banke",
          invoiceId: mejl.invoiceId,
          clientId: mejl.clientId,
          amount: mejl.amount ?? undefined,
          currency: mejl.currency ?? undefined,
        },
      });
      console.log(JSON.stringify({ broj }));
      break;
    }
    case "count-fx-prodaja": {
      // Korak 9i-2 (e2e/mejlovi-banke-7a-podrazumevana-prodaja.spec.ts i prodaj-devize testovi) - broj
      // FxProdaja redova za dati bankEmailId i/ili izvor ("priliv"|"samostalno"), da test proveri da se
      // evidencija upisuje TAČNO JEDNOM pri stvarnom slanju (isti princip kao "count-income-mejl-banke").
      const a = argumenti as { bankEmailId?: string; izvor?: string };
      const broj = await prisma.fxProdaja.count({
        where: {
          ...(a.bankEmailId ? { bankEmailId: a.bankEmailId } : {}),
          ...(a.izvor ? { izvor: a.izvor } : {}),
        },
      });
      console.log(JSON.stringify({ broj }));
      break;
    }
    case "get-income-za-mejl": {
      // Korak 8e dopuna (e2e druga-valuta tok) - vraća Income red povezan sa ovim mejlom banke (preko
      // invoiceId+clientId+source="mejl_banke", isti ključ kao "count-income-mejl-banke" iznad), da test
      // proveri da su amount/currency UVEK iz priliva (mejla), nikad iz fakture (koja može biti druge
      // valute/iznosa, Korak 8e dopuna).
      const mejl = await prisma.bankEmail.findUniqueOrThrow({ where: { id: argumenti.id as string } });
      const prihod = await prisma.income.findFirst({
        where: {
          businessId: mejl.businessId,
          source: "mejl_banke",
          invoiceId: mejl.invoiceId,
          clientId: mejl.clientId,
        },
      });
      console.log(
        JSON.stringify(
          prihod
            ? {
                amount: prihod.amount,
                currency: prihod.currency,
                kind: prihod.kind,
                rate: prihod.rate,
                amountRsd: prihod.amountRsd,
                invoiceId: prihod.invoiceId,
                // Korak 8g: provera da je partija knjiženja uneta na ekranu odobravanja stvarno upisana.
                partijaKnjizenja: prihod.partijaKnjizenja,
              }
            : null,
        ),
      );
      break;
    }
    case "seed-exchange-rate": {
      // Korak 9h, e2e test "povratak izvora": mock fajl (scripts/e2e-server.ts) je FIKSAN za ceo život
      // e2e servera (jedan proces) - ne može da se menja posred testa da simulira "izvor je sad dostupan
      // za ovu valutu". Direktan upis u keš (ExchangeRate) je funkcionalno isto, pošto getSrednjiKurs
      // UVEK prvo gleda keš (kursevi-db.ts) - test ovim simulira da je izvor upravo odgovorio, bez
      // diranja mreže/mock fajla.
      const a = argumenti as { rateDate: string; currency: string; rate: number; listNumber?: number };
      const rateDate = new Date(a.rateDate);
      await prisma.exchangeRate.upsert({
        where: { rateDate_currency: { rateDate, currency: a.currency } },
        create: { rateDate, currency: a.currency, rate: String(a.rate), listNumber: a.listNumber ?? 1, listDate: rateDate, source: "mock" },
        update: { rate: String(a.rate), listNumber: a.listNumber ?? 1, listDate: rateDate, source: "mock" },
      });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "kursevi-cisti": {
      // ExchangeRate je GLOBALNA tabela (nije vezana za probnu firmu, zato je ne čisti "mejlovi-cisti").
      // GBP/CHF su REZERVISANE valute za e2e testove Koraka 9h (nijedan drugi e2e fajl ih ne koristi,
      // videti CITAJ_ME.md) - brisanje po valuti (ne po datumu) je dovoljno i bezbedno za ponovljena
      // pokretanja istog dana (zadatak tačka 4: "pokreni 2x" da se uhvate flaky testovi).
      await prisma.exchangeRate.deleteMany({ where: { currency: { in: ["GBP", "CHF"] } } });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "create-completed-import": {
      // Poništavanje uvoza (e2e/ponisti-uvoz.spec.ts) - seeduje VEĆ ZAVRŠEN uvoz DIREKTNO (bez vožnje kroz
      // ubacivanje -> pregled -> potvrda, koji je već pokriven u e2e/prvi-ulaz-uvoz.spec.ts) - jedna
      // faktura "placena" (sa svojom Income preko importBatchId, isti kod kao pravi potvrdiUvoz -
      // createInvoiceWithHistory), jedna "poslata" (test je kasnije ručno označava kao plaćenu preko UI-a,
      // da proveri da DIRANA faktura ostaje posle poništaja), jedna uplata bez fakture, jedna ponavljajuća
      // "pauzirana".
      const { createInvoiceWithHistory } = await import("../src/lib/invoices");
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      const klijent = await prisma.client.create({
        data: { businessId: biznis.id, name: "E2E Uvoz Poništi Klijent", address: "Test adresa 1" },
      });

      const batch = await prisma.importBatch.create({
        data: { businessId: biznis.id, status: "zavrsen", committedAt: new Date("2026-12-22T09:00:00.000Z") },
      });
      await prisma.importFile.create({
        data: { importBatchId: batch.id, fileName: "fakture.xlsx", sizeBytes: 100, status: "procitano" },
      });
      await prisma.importFile.create({
        data: { importBatchId: batch.id, fileName: "uplate.xlsx", sizeBytes: 100, status: "procitano" },
      });

      const datum = new Date("2026-12-20T00:00:00.000Z");
      const fakturaPlacena = await createInvoiceWithHistory(biznis.id, {
        clientId: klijent.id,
        currency: "RSD",
        lang: "sr",
        issueDate: datum,
        dueDays: 15,
        status: "placena",
        sentAt: datum,
        paidDate: datum,
        items: [{ desc: "E2E uvezena faktura", qty: 1, price: 100000 }],
        importBatchId: batch.id,
      });
      const fakturaNedirana = await createInvoiceWithHistory(biznis.id, {
        clientId: klijent.id,
        currency: "RSD",
        lang: "sr",
        issueDate: datum,
        dueDays: 15,
        status: "poslata",
        sentAt: datum,
        items: [{ desc: "E2E uvezena faktura 2", qty: 1, price: 50000 }],
        importBatchId: batch.id,
      });
      await prisma.income.create({
        data: {
          businessId: biznis.id,
          date: datum,
          currency: "RSD",
          amount: 30000,
          amountRsd: 30000,
          source: "rucno",
          kind: "dinarski",
          importBatchId: batch.id,
        },
      });
      const ponavljajuca = await prisma.recurringInvoice.create({
        data: {
          businessId: biznis.id,
          clientId: klijent.id,
          amount: 20000,
          dayOfMonth: 20,
          startDate: datum,
          mode: "ask",
          status: "pauzirana",
          nextDate: new Date("2027-01-20T00:00:00.000Z"),
          importBatchId: batch.id,
        },
      });

      console.log(
        JSON.stringify({
          importBatchId: batch.id,
          fakturaPlacenaId: fakturaPlacena.id,
          fakturaNediranaId: fakturaNedirana.id,
          recurringId: ponavljajuca.id,
        }),
      );
      break;
    }
    case "cisti-uvoz-podataka": {
      // "Prvi ulaz" deo 2 (uvoz podataka, e2e/prvi-ulaz-uvoz.spec.ts) - briše sve što je ceo tok (ubacivanje
      // -> pregled -> potvrda) stvarno upisao preko E2E Probne Firme, da ponovljeno pokretanje paketa (ili
      // drugi spec fajlovi koji gledaju iste fakture/prihode/klijente te firme) ne vide ostatke prethodnog
      // uvoza. Invoice/Income/RecurringInvoice.importBatchId je onDelete:SetNull (schema.prisma) - zato se
      // BRIŠU eksplicitno PRE ImportBatch (čiji cascade inače samo nuliše tu vezu, ne briše redove).
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      const grupe = await prisma.importBatch.findMany({ where: { businessId: biznis.id }, select: { id: true } });
      const idGrupa = grupe.map((g) => g.id);
      if (idGrupa.length > 0) {
        await prisma.invoice.deleteMany({ where: { importBatchId: { in: idGrupa } } });
        await prisma.income.deleteMany({ where: { importBatchId: { in: idGrupa } } });
        await prisma.recurringInvoice.deleteMany({ where: { importBatchId: { in: idGrupa } } });
        await prisma.importBatch.deleteMany({ where: { id: { in: idGrupa } } });
      }
      // Klijenti koje je uvoz sâm napravio (find-or-create po nazivu) - prepoznatljivi po test-markeru u
      // nazivu (isti princip kao "E2E Probna Firma" - test fajl uvek koristi imena koja počinju sa "E2E").
      await prisma.client.deleteMany({ where: { businessId: biznis.id, name: { startsWith: "E2E Uvoz" } } });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "set-prihod-upisivanje-mode": {
      // "Prihod na čekanju" (zadatak, e2e/prihod-na-cekanju.spec.ts) - direktan upis Business.
      // prihodUpisivanjeMode ("rucno"|"na_cekanju"|"odmah"), bez prolaska kroz Podešavanja > Računi
      // (taj ekran ima sopstvenu proveru u istom spec fajlu preko stvarne forme).
      const a = argumenti as { mode: string; businessId?: string };
      const biznis = a.businessId
        ? { id: a.businessId }
        : await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      await prisma.business.update({ where: { id: biznis.id }, data: { prihodUpisivanjeMode: a.mode } });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    case "create-income-na-cekanju": {
      // "Prihod na čekanju" (zadatak, e2e/prihod-na-cekanju.spec.ts) - pravi STVARNU poslatu fakturu
      // (createInvoiceWithHistory, isti razlog kao create-invoice-poslata) I prihod "na_cekanju" vezan za
      // nju preko invoiceId, sa punom kontrolom nad issueDate/dueDays - deterministički rok (za razliku
      // od slanja kroz pravi UI tok, gde bi rok zavisio od "danas" u trenutku pokretanja testa).
      const { createInvoiceWithHistory } = await import("../src/lib/invoices");
      const a = argumenti as {
        klijent: string;
        valuta: string;
        cenaPara: number;
        issueDateIso: string;
        dueDays: number;
      };
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      const klijent = await prisma.client.findFirstOrThrow({
        where: { businessId: biznis.id, name: { contains: a.klijent } },
      });
      const faktura = await createInvoiceWithHistory(biznis.id, {
        clientId: klijent.id,
        currency: a.valuta,
        lang: "sr",
        issueDate: new Date(a.issueDateIso),
        dueDays: a.dueDays,
        items: [{ desc: "E2E Na čekanju", qty: 1, price: a.cenaPara }],
        status: "poslata",
        sentAt: new Date(a.issueDateIso),
      });
      const prihod = await prisma.income.create({
        data: {
          businessId: biznis.id,
          invoiceId: faktura.id,
          clientId: klijent.id,
          date: new Date(a.issueDateIso),
          currency: a.valuta,
          amount: a.cenaPara,
          kind: "devizni",
          source: "rucno",
          status: "na_cekanju",
        },
      });
      console.log(JSON.stringify({ fakturaId: faktura.id, broj: faktura.number, incomeId: prihod.id }));
      break;
    }
    case "get-income": {
      const prihod = await prisma.income.findUniqueOrThrow({ where: { id: argumenti.id as string } });
      console.log(JSON.stringify(prihod));
      break;
    }
    case "get-income-po-opisu-stavke": {
      // "Prihod na čekanju" (zadatak, e2e/prihod-na-cekanju.spec.ts) - nalazi prihod preko JEDINSTVENOG
      // markera u opisu stavke fakture (ne preko agregatnih brojeva na stranici, koji su osetljivi na
      // deljeno stanje probne firme pri punom paketu - videti komentar u delete-prihod-na-cekanju-podaci).
      const a = argumenti as { opisStavke: string };
      const faktura = await prisma.invoice.findFirstOrThrow({
        where: { items: { some: { desc: a.opisStavke } } },
        include: { items: true },
        orderBy: { createdAt: "desc" },
      });
      const prihod = await prisma.income.findFirstOrThrow({ where: { invoiceId: faktura.id } });
      console.log(JSON.stringify(prihod));
      break;
    }
    case "delete-prihod-na-cekanju-podaci": {
      // Čisti sve što ovaj spec fajl pravi preko E2E Probne Firme (fakture+prihodi+obaveštenja vezani za
      // njih) - isti razlog/obrazac kao cisti-uvoz-podataka (ponovljeno pokretanje / drugi spec fajlovi
      // koji gledaju iste zbire ne smeju da vide ostatke). Prepoznaju se po markeru u opisu stavke
      // fakture ("E2E Na čekanju") koji ovaj spec fajl uvek koristi.
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      const fakture = await prisma.invoice.findMany({
        where: { businessId: biznis.id, items: { some: { desc: { startsWith: "E2E Na čekanju" } } } },
        select: { id: true },
      });
      const idFaktura = fakture.map((f) => f.id);
      await prisma.notification.deleteMany({
        where: { businessId: biznis.id, obavezaKljuc: { in: (await prisma.income.findMany({ where: { invoiceId: { in: idFaktura } }, select: { id: true } })).map((i) => i.id) } },
      });
      await prisma.income.deleteMany({ where: { invoiceId: { in: idFaktura } } });
      await prisma.invoiceEvent.deleteMany({ where: { invoiceId: { in: idFaktura } } });
      await prisma.invoiceItem.deleteMany({ where: { invoiceId: { in: idFaktura } } });
      await prisma.invoice.deleteMany({ where: { id: { in: idFaktura } } });
      console.log(JSON.stringify({ ok: true, obrisano: idFaktura.length }));
      break;
    }
    case "create-ai-messages-bulk": {
      // AI knjigovođa, Korak 3 od 3 - e2e/ai-knjigovodja.spec.ts, test "429 dnevni/10-minutni limit": pravi
      // `broj` lažnih KORISNIČKIH poruka (iste kao da ih je AI knjigovođa zaista obradila, vidi
      // proveriOgranicenjePoruka u ai-knjigovodja-ogranicenje.ts) da sledeća poruka poslata preko UI-ja
      // stvarno udari u 429, bez da test stvarno šalje 20 poruka preko interfejsa.
      const biznis = await prisma.business.findFirstOrThrow({
        where: { name: "E2E Probna Firma" },
        include: { owner: true },
      });
      const razgovor = await prisma.aiConversation.create({
        data: { businessId: biznis.id, userId: biznis.ownerId, title: "E2E limit poruka (izmišljeno)" },
      });
      const broj = argumenti.broj as number;
      await prisma.aiMessage.createMany({
        data: Array.from({ length: broj }, (_, i) => ({
          conversationId: razgovor.id,
          role: "user",
          content: [{ type: "text", text: `E2E test poruka ${i + 1}` }],
        })),
      });
      console.log(JSON.stringify({ ok: true, razgovorId: razgovor.id }));
      break;
    }
    case "delete-ai-conversations": {
      // AI knjigovođa, Korak 3 od 3 (ekran) - čisti SVE razgovore probne firme posle e2e/ai-knjigovodja.
      // spec.ts (AiMessage se briše kaskadno preko AiConversation.id, isti princip kao delete-notifications
      // iznad). Bezbedno za ostale spec fajlove - deljena probna firma nema sopstvenih AI razgovora van
      // ovog spec-a.
      const biznis = await prisma.business.findFirstOrThrow({ where: { name: "E2E Probna Firma" } });
      await prisma.aiConversation.deleteMany({ where: { businessId: biznis.id } });
      console.log(JSON.stringify({ ok: true }));
      break;
    }
    default:
      throw new Error(`Nepoznata komanda: ${komanda}`);
  }
}

main()
  .catch((greska) => {
    console.error(greska);
    process.exitCode = 1;
  })
  .finally(async () => {
    const { prisma } = await import("../src/lib/prisma");
    await prisma.$disconnect();
  });
