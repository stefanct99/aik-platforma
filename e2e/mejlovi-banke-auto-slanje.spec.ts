// Mejlovi banke, Korak 6c dopuna - e2e za AUTOMATSKO slanje (pun put STVARAN prijem (api/prijem-mejla) ->
// pokusajAutomatskoSlanje, ne samo DB sloj izolovano - taj nivo već pokrivaju src/lib/mejl-banke-auto-
// slanje-db.test.ts/mejl-banke-auto-slanje.test.ts, Vitest nad aik_test). Iskorišćene pomoćne funkcije
// osnovnoTelo/posaljiMejl iz e2e/mejlovi-banke-prijem.spec.ts (premeštene u mejlovi-banke-prijem-
// posaljiMejl.ts baš zbog ovog fajla - videti komentar tamo) i nove scripts/e2e-db.ts komande iz ove
// dopune (set-podesavanja-slanja/set-client-autosend/count-poslato-automatski/delete-client).
//
// DVE NAPOMENE O OGRANIČENJIMA E2E PROVERE (zadatak: "ako ne možeš, napiši zašto, ne preskači tiho"):
// 1) "Obaveštenje ispisano" (scenario a) i "neuspelo obaveštenje ne poništava slanje" (scenario j) -
//    posaljiRazvojniMejl SAMO ispisuje u konzolu Next.js servera (RAZVOJNI REŽIM, src/lib/mail.ts).
//    Playwright webServer (playwright.config.ts) NE prosleđuje stdout tog procesa u test proces
//    (nije podešeno stdout:"pipe") - e2e test zato NE MOŽE da pročita taj ispis. Umesto toga, scenario
//    (a) i (j) provere POSLEDICU poziva (status/istorija/faktura/Income), a sâm POZIV posaljiRazvojniMejl
//    (uspešan i neuspešan) je već izolovano i pouzdano testiran u mejl-banke-auto-slanje-db.test.ts
//    (mock funkcije, Vitest) - taj nivo direktno proverava da li je pozvana i sa kojim argumentima.
// 2) Korak 9i-2: automatsko slanje NIKAD ne šalje Zahtev za prodaju deviza (izbor "Šta radimo sa
//    devizama?" postoji samo na ekranu ručnog odobravanja - vidi mejlovi-banke-7a-podrazumevana-prodaja.spec.ts),
//    zato scenariji (b)/(c) ispod dokazuju SUPROTNO od onoga što su nekad proveravali: da fxMode/
//    fxSellPercent više NE UTIČU na automatsko slanje (fxProdatoAmount ostaje null čak i uz "prodaj_sve"/
//    "prodaj_deo" podešeno).
import { test, expect, type Page } from "@playwright/test";
import { e2eDb } from "./db";
import { osnovnoTelo, posaljiMejl, sintetickiPrilogPoznatogObavestenja } from "./mejlovi-banke-prijem-posaljiMejl";

test.describe.configure({ mode: "serial" });

function ociscenaBaza() {
  e2eDb("mejlovi-cisti");
}

test.beforeAll(() => ociscenaBaza());
test.afterAll(() => ociscenaBaza());

type Inbound = { inboundSlug: string; inboundCode: string };
type BankEmailPolja = {
  status: string;
  amount: number | null;
  currency: string | null;
  fxProdatoAmount: number | null;
  fxKurs: number | null;
  fxDobijenoRsd: number | null;
  istorija: { label: string; at: string }[];
};

// Šalje JEDAN priliv preko STVARNOG endpoint-a (api/prijem-mejla), isti princip kao mejlovi-banke-
// prijem.spec.ts. "odgovoriNa" (opciono) ide na NAREDNI red teksta - E2E_MB_PRILIV-ova treća grupa ide do
// kraja REDA (ne celog teksta), pa se dva markera ovako bezbedno kombinuju u istom telu mejla.
async function posaljiPriliv(
  page: Page,
  subject: string,
  iznosTekst: string,
  valuta: string,
  posiljalac: string,
  odgovoriNa?: string,
) {
  const { inboundSlug, inboundCode } = e2eDb("get-e2e-firma-inbound") as Inbound;
  const linije = [`E2E_MB_PRILIV:${iznosTekst}:${valuta}:${posiljalac}`];
  if (odgovoriNa) linije.push(`E2E_MB_ODGOVORI_NA:${odgovoriNa}`);
  const odgovor = await posaljiMejl(
    page,
    inboundSlug,
    inboundCode,
    osnovnoTelo({
      subject,
      text: linije.join("\n"),
      // Korak 9i-1: podrazumevano Reply-To ISTO kao pošiljalac (ovaj fajl nigde ne menja "from") - drugi
      // izvor adrese kad "odgovoriNa" nije zadat. Testovi f2/f3/f4 i dalje zahtevaju "treba_pomoc" jer
      // njihov EKSPLICITNI (sumnjiv) kandidat iz teksta ima prednost i odbija se BEZ prelaska na ovaj Reply-To.
      replyTo: "obavestenja@erstebank.rs",
      attachments: await sintetickiPrilogPoznatogObavestenja(subject, valuta === "RSD"),
    }),
  );
  return { odgovor, telo: await odgovor.json() };
}

// Korak 8g (zadatak tačka 4): dinarski priliv zahteva partiju knjiženja, koja se unosi SAMO ručno na
// ekranu odobravanja - zato dinarski NIKAD ne kvalifikuje se za automatsko slanje, čak ni uz opšte "auto"
// (ranije je ovde prolazio do "poslato_automatski" - namerna izmena ponašanja, puna provera u
// e2e/mejlovi-banke-8g.spec.ts).
test("a) dinarski priliv, opšte 'auto' - NIKAD automatski, ostaje ceka_odobrenje (partija knjiženja zahteva ručni unos)", async ({
  page,
}) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "proknjizi" });
  const { id: fakturaId, broj } = e2eDb("create-invoice-poslata", {
    klijent: "Dinarska",
    valuta: "RSD",
    issueDateIso: new Date().toISOString(),
    dueDays: 15,
    cenaPara: 5_000_000,
  }) as { id: string; broj: string };

  const { telo } = await posaljiPriliv(page, "Auto a) dinarski priliv", "50.000,00", "RSD", "Dinarska Firma (E2E)");
  expect(telo.mejlBanke.status).toBe("ceka_odobrenje");

  const mejl = e2eDb("get-bank-email", { id: telo.mejlBanke.bankEmailId }) as BankEmailPolja;
  expect(mejl.istorija.map((s) => s.label)).toContain(
    "Nisam poslao automatski: dinarski priliv zahteva partiju knjiženja, koju ne mogu popuniti bez ručnog unosa.",
  );

  const faktura = e2eDb("invoice-by-number", { number: broj }) as { status: string };
  expect(faktura.status).toBe("poslata"); // nepromenjena - ništa nije poslato.

  e2eDb("delete-invoice", { id: fakturaId });
});

// Korak 9i-2 (zadatak tačka 1): fxMode/fxSellPercent više NE odlučuju ništa o automatskom slanju -
// "Šta radimo sa devizama?" postoji samo na ekranu ručnog odobravanja (Mb24-26, vidi
// mejlovi-banke-7a-podrazumevana-prodaja.spec.ts). Automatsko slanje NIKAD ne prodaje, bez obzira na fxMode -
// testovi ispod NAMERNO i dalje postavljaju fxMode "prodaj_sve"/"prodaj_deo" da dokažu da se podešavanje
// ignoriše (ranije je ovde fxProdatoAmount bio postavljen na prodat iznos).
test("b) devizni priliv, 'auto' + fxMode 'prodaj_sve' (ignorisano) - poslato_automatski, BEZ prodaje (fxProdatoAmount null, fxKurs/fxDobijenoRsd null)", async ({
  page,
}) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "prodaj_sve" });
  const { id: fakturaId } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 7,
    cenaPara: 120_000,
  }) as { id: string };

  const { telo } = await posaljiPriliv(page, "Auto b) devizni, prodaj sve", "1.200,00", "EUR", "Acme Inc. (E2E)");
  expect(telo.mejlBanke.status).toBe("poslato_automatski");

  const mejl = e2eDb("get-bank-email", { id: telo.mejlBanke.bankEmailId }) as BankEmailPolja;
  expect(mejl.fxProdatoAmount).toBeNull();
  expect(mejl.fxKurs).toBeNull();
  expect(mejl.fxDobijenoRsd).toBeNull();

  e2eDb("delete-invoice", { id: fakturaId });
});

test("c) devizni priliv, 'auto' + 'prodaj_deo' (ignorisano) - i dalje BEZ prodaje", async ({ page }) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "prodaj_deo", fxSellPercent: 40 });
  const { id: fakturaId } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 7,
    cenaPara: 100_000,
  }) as { id: string };

  const { telo } = await posaljiPriliv(page, "Auto c) devizni, prodaj deo 40%", "1.000,00", "EUR", "Acme Inc. (E2E)");
  expect(telo.mejlBanke.status).toBe("poslato_automatski");

  const mejl = e2eDb("get-bank-email", { id: telo.mejlBanke.bankEmailId }) as BankEmailPolja;
  expect(mejl.fxProdatoAmount).toBeNull();

  e2eDb("delete-invoice", { id: fakturaId });
});

test("d) devizni priliv, 'auto' + 'proknjizi' - nema Naloga za prodaju deviza (proxy: fxProdatoAmount null)", async ({
  page,
}) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "proknjizi" });
  const { id: fakturaId } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 7,
    cenaPara: 80_000,
  }) as { id: string };

  const { telo } = await posaljiPriliv(page, "Auto d) devizni, proknjizi", "800,00", "EUR", "Acme Inc. (E2E)");
  expect(telo.mejlBanke.status).toBe("poslato_automatski");

  const mejl = e2eDb("get-bank-email", { id: telo.mejlBanke.bankEmailId }) as BankEmailPolja;
  expect(mejl.fxProdatoAmount).toBeNull();

  e2eDb("delete-invoice", { id: fakturaId });
});

test("e) izuzetak klijenta 'auto' uz opšte 'ask' - šalje se automatski", async ({ page }) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "ask", fxMode: "proknjizi" });
  e2eDb("set-client-autosend", { clientName: "Acme", autoSendMode: "auto" });
  const { id: fakturaId } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 7,
    cenaPara: 90_000,
  }) as { id: string };

  const { telo } = await posaljiPriliv(page, "Auto e1) izuzetak auto uz opste ask", "900,00", "EUR", "Acme Inc. (E2E)");
  expect(telo.mejlBanke.status).toBe("poslato_automatski");

  e2eDb("delete-invoice", { id: fakturaId });
});

test("e) izuzetak klijenta 'ask' uz opšte 'auto' - ostaje ceka_odobrenje", async ({ page }) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "proknjizi" });
  e2eDb("set-client-autosend", { clientName: "Acme", autoSendMode: "ask" });

  const { telo } = await posaljiPriliv(page, "Auto e2) izuzetak ask uz opste auto", "700,00", "EUR", "Acme Inc. (E2E)");
  expect(telo.mejlBanke.status).toBe("ceka_odobrenje");

  // Efektivno "ask" se ćuti (bez stavke u Istoriji - zadatak/komentar u mejl-banke-auto-slanje-db.ts:
  // "pisanje razloga na svaki obican mejl bi bilo bucno").
  const mejl = e2eDb("get-bank-email", { id: telo.mejlBanke.bankEmailId }) as BankEmailPolja;
  expect(mejl.istorija.map((s) => s.label)).toEqual(["Mejl stigao"]); // sacuvajMejlBanke upisuje ovaj label.
});

test.describe("f) svaka blokada ostaje ceka_odobrenje sa razlogom u Istoriji", () => {
  test("f1) nema fakture", async ({ page }) => {
    ociscenaBaza();
    e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "proknjizi" });

    const { telo } = await posaljiPriliv(page, "Auto f1) nema fakture", "550,00", "EUR", "Acme Inc. (E2E)");
    expect(telo.mejlBanke.status).toBe("ceka_odobrenje");

    const mejl = e2eDb("get-bank-email", { id: telo.mejlBanke.bankEmailId }) as BankEmailPolja;
    expect(mejl.istorija.map((s) => s.label)).toContain(
      "Nisam poslao automatski: priliv nije povezan sa fakturom.",
    );
  });

  // Korak 9i-1: bezbednosna provera domena se sad primenjuje ODMAH (izaberiAdresuZaSlanje), ne samo kao
  // kasnija blokada automatskog slanja - adresa drugog, nepotvrđenog domena NIKAD ne postaje replyTo, pa
  // mejl ide direktno u "treba_pomoc" (ranije bi stigao do "ceka_odobrenje" sa IZVEDENOM adresom tog
  // domena, a tek automatsko slanje bi bilo blokirano - ta razlika je sad uklonjena, strože ponašanje).
  test("f2) drugi, nepotvrđen domen adrese - treba_pomoc već na prijemu (ne samo blokada auto-slanja)", async ({
    page,
  }) => {
    ociscenaBaza();
    e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "proknjizi" });
    const { id: fakturaId } = e2eDb("create-invoice-poslata", {
      klijent: "Acme",
      valuta: "EUR",
      issueDateIso: new Date().toISOString(),
      dueDays: 7,
      cenaPara: 65_000,
    }) as { id: string };

    const { telo } = await posaljiPriliv(
      page,
      "Auto f2) drugi domen",
      "650,00",
      "EUR",
      "Acme Inc. (E2E)",
      "odgovor@potpunodrugidomen.rs",
    );
    expect(telo.mejlBanke.status).toBe("treba_pomoc");

    const mejl = e2eDb("get-bank-email", { id: telo.mejlBanke.bankEmailId }) as BankEmailPolja & {
      staSamUradio: string[];
    };
    expect(mejl.staSamUradio).toContain("Nisam mogao pouzdano da odredim adresu banke za slanje obrasca.");

    e2eDb("delete-invoice", { id: fakturaId });
  });

  // Korak 9i-1: lookalike domen je NEPOTVRĐEN domen kao i svaki drugi - izaberiAdresuZaSlanje ga odbija
  // ODMAH (ne proba Reply-To/sledeći izvor), pre nego što iko (čak i ručno) vidi pogrešnu adresu.
  test("f3) lookalike domen (erstebank.rs.evil.com) - treba_pomoc, nikad prikazan kao predlog", async ({ page }) => {
    ociscenaBaza();
    e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "proknjizi" });
    const { id: fakturaId } = e2eDb("create-invoice-poslata", {
      klijent: "Acme",
      valuta: "EUR",
      issueDateIso: new Date().toISOString(),
      dueDays: 7,
      cenaPara: 75_000,
    }) as { id: string };

    const { telo } = await posaljiPriliv(
      page,
      "Auto f3) lookalike domen",
      "750,00",
      "EUR",
      "Acme Inc. (E2E)",
      "odgovor@erstebank.rs.evil.com",
    );
    expect(telo.mejlBanke.status).toBe("treba_pomoc");

    const mejl = e2eDb("get-bank-email", { id: telo.mejlBanke.bankEmailId }) as BankEmailPolja & {
      staSamUradio: string[];
    };
    expect(mejl.staSamUradio).toContain("Nisam mogao pouzdano da odredim adresu banke za slanje obrasca.");

    e2eDb("delete-invoice", { id: fakturaId });
  });

  // Korak 9i-1 (ranije Korak 8g): višestruke adrese u tekstu se hvataju na samom prijemu (izaberiAdresuZaSlanje
  // ne može pouzdano da odredi JEDNU adresu, ne prelazi na Reply-To kad je tekst eksplicitan ali nejasan) -
  // priliv ide direktno u "treba_pomoc", automatsko slanje se uopšte ne pokušava.
  test("f4) više adresa za odgovor - treba_pomoc već na prijemu (domen se ne može pouzdano utvrditi)", async ({
    page,
  }) => {
    ociscenaBaza();
    e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "proknjizi" });
    const { id: fakturaId } = e2eDb("create-invoice-poslata", {
      klijent: "Acme",
      valuta: "EUR",
      issueDateIso: new Date().toISOString(),
      dueDays: 7,
      cenaPara: 85_000,
    }) as { id: string };

    const { telo } = await posaljiPriliv(
      page,
      "Auto f4) vise adresa",
      "850,00",
      "EUR",
      "Acme Inc. (E2E)",
      "jedna@erstebank.rs,druga@erstebank.rs",
    );
    expect(telo.mejlBanke.status).toBe("treba_pomoc");

    const mejl = e2eDb("get-bank-email", { id: telo.mejlBanke.bankEmailId }) as BankEmailPolja & {
      staSamUradio: string[];
    };
    expect(mejl.staSamUradio).toContain("Nisam mogao pouzdano da odredim adresu banke za slanje obrasca.");

    e2eDb("delete-invoice", { id: fakturaId });
  });
});

test("g) limit: 10 automatskih slanja prolazi, 11. u istom satu ostaje ceka_odobrenje sa razlogom", async ({
  page,
}) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "proknjizi" });

  // 9 već "poslato_automatski" (direktno u bazi, isti princip kao "limit 20 mejlova banke na sat" u
  // mejlovi-banke-prijem.spec.ts - seed-uj granicu, pa testiraj PRELAZ preko STVARNOG endpoint-a) + 10. koji
  // STVARNO prolazi kroz pun put (ovaj fajl već dokazuje uspešan auto-send u a)-d) - ovde je bitna GRANICA).
  for (let i = 0; i < 9; i++) {
    e2eDb("create-bank-email", {
      subject: `Auto g) seed limit ${i}`,
      receivedAt: new Date().toISOString(),
      kind: "priliv",
      amount: 10_000,
      currency: "EUR",
      status: "poslato_automatski",
      sentAt: new Date().toISOString(),
    });
  }

  const { id: faktura10Id } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 7,
    cenaPara: 200_000,
  }) as { id: string };
  const deseti = await posaljiPriliv(page, "Auto g) 10. slanje", "2.000,00", "EUR", "Acme Inc. (E2E)");
  expect(deseti.telo.mejlBanke.status).toBe("poslato_automatski");

  const { broj: posleDesetog } = e2eDb("count-poslato-automatski") as { broj: number };
  expect(posleDesetog).toBe(10);

  const { id: faktura11Id } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 7,
    cenaPara: 210_000,
  }) as { id: string };
  const jedanaesti = await posaljiPriliv(page, "Auto g) 11. slanje", "2.100,00", "EUR", "Acme Inc. (E2E)");
  expect(jedanaesti.telo.mejlBanke.status).toBe("ceka_odobrenje");

  const mejl11 = e2eDb("get-bank-email", { id: jedanaesti.telo.mejlBanke.bankEmailId }) as BankEmailPolja;
  expect(mejl11.istorija.map((s) => s.label)).toContain(
    "Nisam poslao automatski: dostignut je limit od 10 automatskih slanja na sat.",
  );

  e2eDb("delete-invoice", { id: faktura10Id });
  e2eDb("delete-invoice", { id: faktura11Id });
});

test("h) istovremena dva poziva za isti mejl - banci ode tačno jednom", async ({ page }) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "proknjizi" });
  const { id: fakturaId } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 7,
    cenaPara: 300_000,
  }) as { id: string };

  const { inboundSlug, inboundCode } = e2eDb("get-e2e-firma-inbound") as Inbound;
  const telo = osnovnoTelo({
    subject: "Auto h) istovremena dva poziva",
    text: "E2E_MB_PRILIV:3.000,00:EUR:Acme Inc. (E2E)",
    replyTo: "obavestenja@erstebank.rs", // Korak 9i-1: podrazumevano isto kao pošiljalac (videti posaljiPriliv).
    attachments: await sintetickiPrilogPoznatogObavestenja("Auto h) istovremena dva poziva"),
  });

  const [odgovor1, odgovor2] = await Promise.all([
    posaljiMejl(page, inboundSlug, inboundCode, telo),
    posaljiMejl(page, inboundSlug, inboundCode, telo),
  ]);
  const [telo1, telo2] = await Promise.all([odgovor1.json(), odgovor2.json()]);

  const ishodi = [telo1.mejlBanke.ishod, telo2.mejlBanke.ishod].sort();
  expect(ishodi).toEqual(["duplikat", "sacuvano"]);
  const isti = telo1.mejlBanke.bankEmailId === telo2.mejlBanke.bankEmailId;
  expect(isti).toBe(true);

  const mejl = e2eDb("get-bank-email", { id: telo1.mejlBanke.bankEmailId }) as BankEmailPolja;
  expect(mejl.status).toBe("poslato_automatski");

  const { broj } = e2eDb("count-poslato-automatski") as { broj: number };
  expect(broj).toBe(1); // banci je STVARNO otišlo tačno jednom, ne dvaput.

  e2eDb("delete-invoice", { id: fakturaId });
});

test("i) neuspelo slanje - mejl se vraća u ceka_odobrenje sa 'Automatsko slanje nije uspelo', bez petlje", async ({
  page,
}) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "proknjizi" });
  const { id: fakturaId, broj } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 7,
    cenaPara: 400_000,
  }) as { id: string; broj: string };

  // Marker ide u SUBJEKAT originalnog mejla (podrazumevaniNaslov("Re: " + subject) ga prenosi dalje u
  // naslov ka banci - src/lib/mail.ts ga prepoznaje SAMO uz FAKE_MEJL_BANKE_CITANJE=1, nikad u produkciji).
  const { telo } = await posaljiPriliv(
    page,
    "Auto i) E2E_MB_SLANJE_GRESKA neuspelo slanje",
    "4.000,00",
    "EUR",
    "Acme Inc. (E2E)",
  );
  // "bez petlje" - zahtev se završava normalno (200, bez timeout-a/ponovnog pokušaja unutar istog poziva).
  expect(telo.ok).toBe(true);
  expect(telo.mejlBanke.status).toBe("ceka_odobrenje");

  const mejl = e2eDb("get-bank-email", { id: telo.mejlBanke.bankEmailId }) as BankEmailPolja;
  expect(mejl.istorija.map((s) => s.label)).toContain("Automatsko slanje nije uspelo.");

  const faktura = e2eDb("invoice-by-number", { number: broj }) as { status: string };
  expect(faktura.status).toBe("poslata"); // ništa nije (pogrešno) označeno kao plaćeno.

  e2eDb("delete-invoice", { id: fakturaId });
});

test("j) neuspelo obaveštenje ne poništava slanje", async ({ page }) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "proknjizi" });
  // Marker mora doći iz NAZIVA KLIJENTA (nazivPlatiocaIliZamena bira client.name PRE posiljaocNaziv-a iz
  // AI čitanja) - zato poseban (jednokratan) klijent, obrisan na kraju testa.
  const nazivKlijenta = "E2E_MB_OBAVESTENJE_GRESKA Klijent";
  const { id: klijentId } = e2eDb("create-client", { name: nazivKlijenta }) as { id: string };
  const { id: fakturaId, broj } = e2eDb("create-invoice-poslata", {
    klijent: "E2E_MB_OBAVESTENJE_GRESKA",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 7,
    cenaPara: 500_000,
  }) as { id: string; broj: string };

  const { telo } = await posaljiPriliv(page, "Auto j) neuspelo obavestenje", "5.000,00", "EUR", nazivKlijenta);
  expect(telo.mejlBanke.status).toBe("poslato_automatski"); // slanje banci JE uspelo, uprkos padu obaveštenja.

  const faktura = e2eDb("invoice-by-number", { number: broj }) as { status: string };
  expect(faktura.status).toBe("placena");

  e2eDb("delete-invoice", { id: fakturaId });
  e2eDb("delete-client", { id: klijentId });
});

test("k) NEMA retroaktivnog slanja - mejl koji je već bio ceka_odobrenje ostaje takav kad se podešavanje promeni", async ({
  page,
}) => {
  ociscenaBaza(); // Business.autoSendMode je "ask" posle čišćenja.

  const { telo } = await posaljiPriliv(page, "Auto k) bez retroaktivnog slanja", "650,00", "EUR", "Acme Inc. (E2E)");
  expect(telo.mejlBanke.status).toBe("ceka_odobrenje");

  e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "proknjizi" });

  const mejlPosle = e2eDb("get-bank-email", { id: telo.mejlBanke.bankEmailId }) as BankEmailPolja;
  expect(mejlPosle.status).toBe("ceka_odobrenje"); // NIJE retroaktivno poslat.
  expect(mejlPosle.istorija.map((s) => s.label)).toEqual(["Mejl stigao"]); // bez novih stavki.
});

test("l) lista prikazuje 'Poslato automatski' (desktop svetla i telefon tamna), detalj se otvara bez greške", async ({
  page,
}) => {
  ociscenaBaza();
  e2eDb("set-podesavanja-slanja", { autoSendMode: "auto", fxMode: "proknjizi" });
  const { id: fakturaId } = e2eDb("create-invoice-poslata", {
    klijent: "Acme",
    valuta: "EUR",
    issueDateIso: new Date().toISOString(),
    dueDays: 7,
    cenaPara: 150_000,
  }) as { id: string };
  const subjekat = "Auto l) lista i detalj";
  const { telo } = await posaljiPriliv(page, subjekat, "1.500,00", "EUR", "Acme Inc. (E2E)");
  expect(telo.mejlBanke.status).toBe("poslato_automatski");

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/mejlovi-banke");
  const desktop = page.getByTestId("mejlovi-desktop");
  await expect(desktop.getByText(subjekat)).toBeVisible();
  await expect(desktop.getByText("Poslato automatski")).toBeVisible();

  await page.setViewportSize({ width: 365, height: 800 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/mejlovi-banke");
  const telefon = page.getByTestId("mejlovi-telefon");
  await expect(telefon.getByText(subjekat)).toBeVisible();
  await expect(telefon.getByText("Poslato automatski")).toBeVisible();

  await page.goto(`/mejlovi-banke/${telo.mejlBanke.bankEmailId}`);
  const detaljTelefon = page.getByTestId("mejl-detalj-telefon");
  await expect(detaljTelefon.getByText("Poslato automatski")).toBeVisible();

  e2eDb("delete-invoice", { id: fakturaId });
});
