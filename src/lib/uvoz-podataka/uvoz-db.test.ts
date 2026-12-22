// Integracioni testovi (aik_test, isti obrazac kao invoices.test.ts/kursevi-db.test.ts) - mreža je UVEK
// mock-ovana (popuniKurseveKojiNedostaju zove getSrednjiKurs -> fetch), nikad živi poziv.
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import { prisma } from "../prisma";
import { saveOnboardingStep1 } from "../business";
import {
  ucitajIliZapocniUvoz,
  dodajUvozniFajl,
  ukloniUvozniFajl,
  finalizujUbacivanje,
  ucitajPregled,
  azurirajUkljucenostReda,
  potvrdiUvoz,
  ucitajRezultat,
  vratiUvozNaUbacivanje,
} from "./uvoz-db";

function napraviXlsx(redovi: unknown[][]): Buffer {
  const list = XLSX.utils.aoa_to_sheet(redovi);
  const knjiga = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(knjiga, list, "List1");
  return XLSX.write(knjiga, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

const napravljeniKorisnici: string[] = [];

function nasumicniPib() {
  return String(Math.floor(100000000 + Math.random() * 899999999));
}

async function napraviFirmu() {
  const korisnik = await prisma.user.create({
    data: { id: randomUUID(), name: "Test korisnik", email: `test-${randomUUID()}@primer.rs` },
  });
  napravljeniKorisnici.push(korisnik.id);
  await saveOnboardingStep1(korisnik.id, {
    ownerName: "Test",
    name: "Uvoz Test Firma",
    pib: nasumicniPib(),
    mb: "11112222",
    delatnostCode: "6201",
    delatnostName: "Računarsko programiranje",
    regDate: new Date("2024-01-01"),
  });
  const biznis = await prisma.business.findFirstOrThrow({ where: { ownerId: korisnik.id } });
  return { ...biznis, userId: korisnik.id };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

afterAll(async () => {
  await prisma.recurringInvoice.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.importInvoiceRow.deleteMany({ where: { importBatch: { business: { ownerId: { in: napravljeniKorisnici } } } } });
  await prisma.importPaymentRow.deleteMany({ where: { importBatch: { business: { ownerId: { in: napravljeniKorisnici } } } } });
  await prisma.importFile.deleteMany({ where: { importBatch: { business: { ownerId: { in: napravljeniKorisnici } } } } });
  await prisma.importBatch.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.income.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.invoice.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.client.deleteMany({ where: { business: { ownerId: { in: napravljeniKorisnici } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("uvoz-db - ceo tok", () => {
  it("fajl -> finalizacija -> potvrda upisuje fakturu (uparenu sa uplatom) i uplatu bez fakture, limit se računa", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    const biznis = await napraviFirmu();
    const batch = await ucitajIliZapocniUvoz(biznis.id);

    const xlsxFakture = napraviXlsx([
      ["Broj fakture", "Klijent", "Datum izdavanja", "Iznos", "Valuta"],
      ["26/1-1", "Acme Inc.", "14.01.2026", "1000", "RSD"],
    ]);
    const xlsxUplate = napraviXlsx([
      ["Broj fakture", "Klijent", "Datum uplate", "Iznos", "Valuta"],
      ["26/1-1", "Acme Inc.", "20.01.2026", "1000", "RSD"],
    ]);
    const xlsxOrphan = napraviXlsx([
      ["Klijent", "Datum uplate", "Iznos", "Valuta"],
      ["Northwind Ltd.", "05.02.2026", "500", "EUR"],
    ]);

    const r1 = await dodajUvozniFajl(batch.id, "fakture.xlsx", xlsxFakture);
    const r2 = await dodajUvozniFajl(batch.id, "uplate.xlsx", xlsxUplate);
    const r3 = await dodajUvozniFajl(batch.id, "bez-fakture.xlsx", xlsxOrphan);
    expect(r1.ok && r2.ok && r3.ok).toBe(true);

    await finalizujUbacivanje(batch.id);
    const pregled = await ucitajPregled(batch.id);
    expect(pregled.fakture).toHaveLength(1);
    expect(pregled.uplate).toHaveLength(2);
    expect(pregled.fakture[0].included).toBe(true);

    const potvrda = await potvrdiUvoz(batch.id);
    expect(potvrda).toEqual({ ok: true, vecPotvrdjeno: false });

    const fakture = await prisma.invoice.findMany({ where: { importBatchId: batch.id } });
    expect(fakture).toHaveLength(1);
    expect(fakture[0].status).toBe("placena"); // uparena sa uplatom po broju fakture.

    const uplate = await prisma.income.findMany({ where: { importBatchId: batch.id } });
    // 1 kroz fakturu (createInvoiceWithHistory status:"placena") + 1 "bez fakture" (orphan, Northwind) = 2.
    expect(uplate).toHaveLength(2);
    const orphan = uplate.find((u) => u.currency === "EUR")!;
    expect(orphan.rate).toBeNull(); // devizna, kurs mreža je mock-ovana da ne uspe -> čeka kurs.

    const rezultat = await ucitajRezultat(biznis.userId, batch.id, new Date("2026-03-01T00:00:00Z"));
    expect(rezultat.brojUvezenihFaktura).toBe(1);
    expect(rezultat.brojUvezenihUplata).toBe(2);
    expect(rezultat.brojCekaKurs).toBe(1);
    expect(rezultat.prihod12Meseci).toBe(100000); // samo RSD uplata (1000 RSD = 100000 para), devizna je null dok ceka kurs.
  });

  it("dupli klik na potvrdu ne pravi dupli uvoz (idempotentno)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    const biznis = await napraviFirmu();
    const batch = await ucitajIliZapocniUvoz(biznis.id);
    await dodajUvozniFajl(
      batch.id,
      "f.xlsx",
      napraviXlsx([
        ["Broj fakture", "Klijent", "Datum izdavanja", "Iznos", "Valuta"],
        ["26/2-1", "Acme Inc.", "14.01.2026", "1000", "RSD"],
      ]),
    );
    await finalizujUbacivanje(batch.id);

    const prva = await potvrdiUvoz(batch.id);
    const druga = await potvrdiUvoz(batch.id);
    expect(prva).toEqual({ ok: true, vecPotvrdjeno: false });
    expect(druga).toEqual({ ok: true, vecPotvrdjeno: true });

    const fakture = await prisma.invoice.findMany({ where: { importBatchId: batch.id } });
    expect(fakture).toHaveLength(1);
  });

  it("DVE ISTOVREMENE potvrde (Promise.all, trka) upisuju fakture/uplate/ponavljanja TAČNO JEDNOM", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    const biznis = await napraviFirmu();
    const batch = await ucitajIliZapocniUvoz(biznis.id);
    await dodajUvozniFajl(
      batch.id,
      "f.xlsx",
      napraviXlsx([
        ["Broj fakture", "Klijent", "Datum izdavanja", "Iznos", "Valuta"],
        ["26/2b-1", "Acme Inc.", "14.01.2026", "1000", "RSD"],
        // Ponavljajuća (2 fakture isti klijent/iznos/valuta) - proverava da se i recurring_invoice upiše
        // tačno jednom, ne samo invoice/income.
        ["26/2b-2", "Recurring Klijent", "01.10.2026", "20000", "RSD"],
        ["26/2b-3", "Recurring Klijent", "01.11.2026", "20000", "RSD"],
      ]),
    );
    await finalizujUbacivanje(batch.id);

    // Promise.all (ne sekvencijalno) - OBA zahteva stižu do baze dok je status JOŠ UVEK "spremno", isti
    // obrazac kao dupli klik na dugme ili dva paralelna HTTP zahteva (zadatak).
    const [prva, druga] = await Promise.all([potvrdiUvoz(batch.id), potvrdiUvoz(batch.id)]);
    const rezultati = [prva, druga];
    expect(rezultati.filter((r) => r.ok && !r.vecPotvrdjeno)).toHaveLength(1); // tačno JEDNA stvarno upisala.
    expect(rezultati.filter((r) => r.ok && r.vecPotvrdjeno)).toHaveLength(1); // druga je samo videla "već potvrđeno".

    const fakture = await prisma.invoice.findMany({ where: { importBatchId: batch.id } });
    // 26/2b-1 + 26/2b-2 + 26/2b-3 (sva tri reda postaju obične fakture - "ponavljajuća" samo DODATNO
    // pravi recurring_invoice predlog za najnoviji red iz grupe, ne zamenjuje njegovu fakturu).
    expect(fakture).toHaveLength(3);

    const uplate = await prisma.income.findMany({ where: { importBatchId: batch.id } });
    expect(uplate).toHaveLength(0); // nema posebnih uplata u ovom fajlu - sve su fakture bez uparene uplate.

    const ponavljanja = await prisma.recurringInvoice.findMany({ where: { importBatchId: batch.id } });
    expect(ponavljanja).toHaveLength(1); // ne dva - upisano tačno jednom.
  });

  it("duplikat prema postojećoj fakturi je isključen po defaultu i ne upisuje se ponovo pri potvrdi", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    const biznis = await napraviFirmu();
    const klijent = await prisma.client.create({ data: { businessId: biznis.id, name: "Acme Inc.", address: "" } });
    await prisma.invoice.create({
      data: {
        businessId: biznis.id,
        clientId: klijent.id,
        number: "26/3-1",
        currency: "RSD",
        issueDate: new Date("2026-01-14T00:00:00Z"),
        dueDays: 15,
        status: "poslata",
      },
    });

    const batch = await ucitajIliZapocniUvoz(biznis.id);
    await dodajUvozniFajl(
      batch.id,
      "f.xlsx",
      napraviXlsx([
        ["Broj fakture", "Klijent", "Datum izdavanja", "Iznos", "Valuta"],
        ["26/3-1", "Acme Inc.", "14.01.2026", "1000", "RSD"],
      ]),
    );
    await finalizujUbacivanje(batch.id);

    const pregled = await ucitajPregled(batch.id);
    expect(pregled.fakture[0]).toMatchObject({ isDuplicate: true, duplicateReason: "broj_fakture", included: false });

    await potvrdiUvoz(batch.id);
    const noveFakture = await prisma.invoice.findMany({ where: { businessId: biznis.id, number: "26/3-1" } });
    expect(noveFakture).toHaveLength(1); // samo originalna - duplikat nije upisan jer je included:false.
  });

  it("korisnik može ručno da uključi duplikat natrag (azurirajUkljucenostReda) - onda SE upisuje", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    const biznis = await napraviFirmu();
    const batch = await ucitajIliZapocniUvoz(biznis.id);
    await dodajUvozniFajl(
      batch.id,
      "f.xlsx",
      napraviXlsx([
        ["Broj fakture", "Klijent", "Datum izdavanja", "Iznos", "Valuta"],
        ["26/4-1", "Acme Inc.", "14.01.2026", "1000", "RSD"],
        ["26/4-1", "Acme Inc.", "14.01.2026", "1000", "RSD"], // isti broj dvaput - drugi je duplikat UNUTAR uvoza.
      ]),
    );
    await finalizujUbacivanje(batch.id);
    const pregled = await ucitajPregled(batch.id);
    const duplikat = pregled.fakture.find((f) => f.isDuplicate)!;
    expect(duplikat.included).toBe(false);

    await azurirajUkljucenostReda(batch.id, "faktura", duplikat.id, true);
    const posle = await ucitajPregled(batch.id);
    expect(posle.fakture.find((f) => f.id === duplikat.id)!.included).toBe(true);
  });

  it("red sa greškom (parseError) se NIKAD ne upisuje, čak i ako je included ostao true", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    const biznis = await napraviFirmu();
    const batch = await ucitajIliZapocniUvoz(biznis.id);
    await dodajUvozniFajl(
      batch.id,
      "f.xlsx",
      napraviXlsx([
        ["Broj fakture", "Klijent", "Datum izdavanja", "Iznos", "Valuta"],
        ["26/5-1", "", "14.01.2026", "1000", "RSD"], // nedostaje klijent - parseError.
      ]),
    );
    await finalizujUbacivanje(batch.id);
    const pregled = await ucitajPregled(batch.id);
    expect(pregled.fakture[0].parseError).toBe("Nedostaje klijent.");
    expect(pregled.fakture[0].included).toBe(true); // nije duplikat, pa included ostaje default true.

    await potvrdiUvoz(batch.id);
    const fakture = await prisma.invoice.findMany({ where: { importBatchId: batch.id } });
    expect(fakture).toHaveLength(0);
  });

  it("uklanjanje fajla briše i njegove redove iz pregleda", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    const biznis = await napraviFirmu();
    const batch = await ucitajIliZapocniUvoz(biznis.id);
    const r = await dodajUvozniFajl(
      batch.id,
      "f.xlsx",
      napraviXlsx([
        ["Broj fakture", "Klijent", "Datum izdavanja", "Iznos", "Valuta"],
        ["26/6-1", "Acme Inc.", "14.01.2026", "1000", "RSD"],
      ]),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;

    await ukloniUvozniFajl(batch.id, r.fajl.id);
    const pregled = await ucitajPregled(batch.id);
    expect(pregled.fakture).toHaveLength(0);
  });

  it("ponavljajuća faktura (uključena) pravi NEAKTIVAN (pauzirana) predlog ponavljajuće fakture pri potvrdi", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    const biznis = await napraviFirmu();
    const batch = await ucitajIliZapocniUvoz(biznis.id);
    await dodajUvozniFajl(
      batch.id,
      "f.xlsx",
      napraviXlsx([
        ["Broj fakture", "Klijent", "Datum izdavanja", "Iznos", "Valuta"],
        ["26/7-1", "Recurring Co.", "14.01.2026", "1000", "RSD"],
        ["26/7-2", "Recurring Co.", "13.02.2026", "1000", "RSD"],
      ]),
    );
    await finalizujUbacivanje(batch.id);
    const pregled = await ucitajPregled(batch.id);
    expect(pregled.ponavljaju).toHaveLength(1);

    await potvrdiUvoz(batch.id);
    const predlozi = await prisma.recurringInvoice.findMany({ where: { importBatchId: batch.id } });
    expect(predlozi).toHaveLength(1);
    expect(predlozi[0].status).toBe("pauzirana");
    expect(predlozi[0].mode).toBe("ask");

    const rezultat = await ucitajRezultat(biznis.userId, batch.id, new Date("2026-03-01T00:00:00Z"));
    expect(rezultat.brojPredlogaPonavljanja).toBe(1);

    // Zadatak tačka 3 (mejlovi): nijedan automatski mehanizam ne sme da uzme uvezeni predlog i nešto sa
    // njim uradi dok korisnik izričito ne aktivira - generisiPonavljajuceFakture je JEDINI postojeći
    // mehanizam koji generiše (i, na "auto" režimu, šalje) fakture iz ponavljajućih; predlog je uvek
    // "pauzirana"+mode:"ask", pa mora da vrati PRAZNO (ni generisano, ni poslato) bez obzira na datum.
    const { generisiPonavljajuceFakture } = await import("../recurring-invoices");
    const generisano = await generisiPonavljajuceFakture(biznis.userId, new Date("2027-06-01T00:00:00Z"));
    expect(generisano).toHaveLength(0);
    expect(await prisma.invoice.count({ where: { businessId: biznis.id, importBatchId: null } })).toBe(0);
  });

  it("veličina/broj fajlova: fajl preko 20MB i preko 10 fajlova se odbijaju jasnom porukom", async () => {
    const biznis = await napraviFirmu();
    const batch = await ucitajIliZapocniUvoz(biznis.id);

    const prevelik = Buffer.concat([Buffer.from("Klijent,Iznos\n"), Buffer.alloc(21 * 1024 * 1024, "a")]);
    const rVelicina = await dodajUvozniFajl(batch.id, "prevelik.csv", prevelik);
    expect(rVelicina).toEqual({ ok: false, razlog: "Fajl je veći od 20 MB." });

    for (let i = 0; i < 10; i++) {
      const r = await dodajUvozniFajl(batch.id, `f${i}.csv`, Buffer.from(`Klijent,Iznos\nTest ${i},100\n`));
      expect(r.ok).toBe(true);
    }
    const r11 = await dodajUvozniFajl(batch.id, "f11.csv", Buffer.from("Klijent,Iznos\nTest 11,100\n"));
    expect(r11).toEqual({ ok: false, razlog: "Najviše 10 fajlova odjednom." });
  });

  it("'Nazad' sa pregleda vraća status na 'u_toku' da ubacivanje ne preusmeri odmah nazad na pregled", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    const biznis = await napraviFirmu();
    const batch = await ucitajIliZapocniUvoz(biznis.id);
    await dodajUvozniFajl(
      batch.id,
      "f.xlsx",
      napraviXlsx([
        ["Broj fakture", "Klijent", "Datum izdavanja", "Iznos", "Valuta"],
        ["26/8-1", "Acme Inc.", "14.01.2026", "1000", "RSD"],
      ]),
    );
    await finalizujUbacivanje(batch.id);
    expect((await prisma.importBatch.findUniqueOrThrow({ where: { id: batch.id } })).status).toBe("spremno");

    await vratiUvozNaUbacivanje(batch.id);
    expect((await prisma.importBatch.findUniqueOrThrow({ where: { id: batch.id } })).status).toBe("u_toku");

    // Ne dira "zavrsen" (potvrđen uvoz) - rezultat ekran nema "Nazad", ovo je bezbednosna mreža.
    await finalizujUbacivanje(batch.id);
    await potvrdiUvoz(batch.id);
    await vratiUvozNaUbacivanje(batch.id);
    expect((await prisma.importBatch.findUniqueOrThrow({ where: { id: batch.id } })).status).toBe("zavrsen");
  });

  it("ponovno finalizovanje (posle 'Nazad') NE prepisuje ručno isključen red, ali NOVI dodati red i dalje dobija podrazumevani included", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    const biznis = await napraviFirmu();
    const batch = await ucitajIliZapocniUvoz(biznis.id);
    await dodajUvozniFajl(
      batch.id,
      "f.xlsx",
      napraviXlsx([
        ["Broj fakture", "Klijent", "Datum izdavanja", "Iznos", "Valuta"],
        ["26/9-1", "Acme Inc.", "14.01.2026", "1000", "RSD"],
      ]),
    );
    await finalizujUbacivanje(batch.id);
    const pregled1 = await ucitajPregled(batch.id);
    const redAcme = pregled1.fakture[0];
    expect(redAcme.included).toBe(true); // nije duplikat - podrazumevano uključen.

    // Korisnik ga RUČNO isključi, pa ide "Nazad" i dodaje još jedan fajl.
    await azurirajUkljucenostReda(batch.id, "faktura", redAcme.id, false);
    await vratiUvozNaUbacivanje(batch.id);
    await dodajUvozniFajl(
      batch.id,
      "g.xlsx",
      napraviXlsx([
        ["Broj fakture", "Klijent", "Datum izdavanja", "Iznos", "Valuta"],
        ["26/9-2", "Northwind Ltd.", "15.01.2026", "2000", "RSD"],
      ]),
    );
    await finalizujUbacivanje(batch.id);

    const pregled2 = await ucitajPregled(batch.id);
    expect(pregled2.fakture.find((f) => f.id === redAcme.id)!.included).toBe(false); // sačuvano.
    expect(pregled2.fakture.find((f) => f.invoiceNumber === "26/9-2")!.included).toBe(true); // nov red.
  });

  // IDOR (zadatak) - fileId/rowId koji NE pripada datom importBatchId mora da baci grešku, bez ikakve
  // promene u bazi (actions.ts prvo proverava da importBatchId pripada firmi, ali fileId/rowId stiže
  // sa klijenta nezavisno - ove funkcije su druga linija odbrane).
  describe("IDOR - fileId/rowId iz tuđeg uvoza", () => {
    it("ukloniUvozniFajl baca grešku za fileId iz TUĐEG uvoza (druge firme) i ne menja ništa", async () => {
      vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
      const mojaFirma = await napraviFirmu();
      const tudjaFirma = await napraviFirmu();

      const mojBatch = await ucitajIliZapocniUvoz(mojaFirma.id);
      const tudjBatch = await ucitajIliZapocniUvoz(tudjaFirma.id);
      const tudjFajl = await dodajUvozniFajl(
        tudjBatch.id,
        "tudj.xlsx",
        napraviXlsx([
          ["Broj fakture", "Klijent", "Datum izdavanja", "Iznos", "Valuta"],
          ["26/10-1", "Tudj Klijent", "14.01.2026", "1000", "RSD"],
        ]),
      );
      expect(tudjFajl.ok).toBe(true);
      if (!tudjFajl.ok) return;

      await expect(ukloniUvozniFajl(mojBatch.id, tudjFajl.fajl.id)).rejects.toThrow();

      // Tuđi fajl i njegovi redovi su i dalje netaknuti.
      const tudjiPregled = await ucitajPregled(tudjBatch.id);
      expect(tudjiPregled.fakture).toHaveLength(1);
      const fajlPostoji = await prisma.importFile.findUnique({ where: { id: tudjFajl.fajl.id } });
      expect(fajlPostoji).not.toBeNull();
    });

    it("azurirajUkljucenostReda baca grešku za rowId iz TUĐEG uvoza (druge firme) i ne menja included", async () => {
      vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
      const mojaFirma = await napraviFirmu();
      const tudjaFirma = await napraviFirmu();

      const mojBatch = await ucitajIliZapocniUvoz(mojaFirma.id);
      const tudjBatch = await ucitajIliZapocniUvoz(tudjaFirma.id);
      await dodajUvozniFajl(
        tudjBatch.id,
        "tudj.xlsx",
        napraviXlsx([
          ["Broj fakture", "Klijent", "Datum izdavanja", "Iznos", "Valuta"],
          ["26/10-2", "Tudj Klijent", "14.01.2026", "1000", "RSD"],
        ]),
      );
      await finalizujUbacivanje(tudjBatch.id);
      const tudjPregledPre = await ucitajPregled(tudjBatch.id);
      const tudjRed = tudjPregledPre.fakture[0];
      expect(tudjRed.included).toBe(true);

      await expect(azurirajUkljucenostReda(mojBatch.id, "faktura", tudjRed.id, false)).rejects.toThrow();

      const tudjPregledPosle = await ucitajPregled(tudjBatch.id);
      expect(tudjPregledPosle.fakture.find((f) => f.id === tudjRed.id)!.included).toBe(true); // netaknuto.
    });
  });
});
