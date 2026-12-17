// Mejlovi banke, Korak 6c ("automatska obrada (srž)") - DB orkestrator za automatsko slanje. Pozvan
// ISKLJUČIVO iz mejl-banke-obrada-db.ts (obradiMejlBanke), odmah pošto je mejl sačuvan sa statusom
// ceka_odobrenje - NIKAD retroaktivno, NIKAD sa cron-a (zadatak tačka F). Funkcija NIKAD ne baca (isto
// obećanje kao obradiMejlBanke) - svaka neočekivana greška se hvata, mejl ostaje ceka_odobrenje.
import { prisma } from "./prisma";
import {
  efektivnoAutoSendKlijenta,
  odrediUzrokAutoSlanja,
  type AutoSendMode,
  type FxMode,
  type KlijentAutoSendMode,
} from "./mejl-banke-podesavanja";
import {
  NAJVISE_AUTOMATSKIH_SLANJA_NA_SAT,
  RAZLOG_LIMIT,
  RAZLOG_SLANJE_NIJE_USPELO,
  dopuniStaSamUradioAutomatski,
  izgradiIstorijuAutomatski,
  izracunajFxProdajuAutomatski,
  procenatProdaje,
  proveriUsloveAutoSlanja,
} from "./mejl-banke-auto-slanje";
import { izracunajPrilozi, nazivFajlaPriloga, podrazumevanaPoruka, podrazumevaniNaslov, type IstorijaStavka } from "./mejl-banke-odobri";
import { nazivPlatiocaIliZamena, type BankEmailStatus } from "./bank-emails";
import { formatNovacPunoKod } from "./money";
import { posaljiMejlBanci, posaljiRazvojniMejl } from "./mail";
import { oznaciMejlPoslatimAutomatski } from "./bank-emails-odobri-db";
import { popuniKurseveKojiNedostaju } from "./kursevi";

export type UlazAutoSlanja = {
  businessId: string;
  bankEmailId: string;
  clientId: string;
  subject: string;
  amount: number | null;
  currency: string | null;
  invoiceId: string | null;
  invoiceNumber: string | null;
  posiljaocNaziv: string | null;
  replyTo: string;
  senderEmail: string;
  receivedAt: Date;
  staSamUradio: string[];
};

// Upisuje JEDNU stavku razloga u Istoriju (zadatak tačka A: "bez ponavljanja iste stavke" - automatski
// zadovoljeno, ovaj hook se poziva TAČNO JEDNOM po mejlu, nikad ponovo za isti red). Atomski updateMany sa
// uslovom status=ceka_odobrenje (isti obrazac kao svuda u ovom modulu) - ako je u međuvremenu nešto drugo
// promenilo status, razlog se ne upisuje (nema šta da se objasni, mejl više nije u tom stanju).
async function zabeleziRazlogBlokade(bankEmailId: string, razlog: string): Promise<void> {
  const mejl = await prisma.bankEmail.findUnique({ where: { id: bankEmailId }, select: { istorija: true } });
  if (!mejl) return;
  const postojeca = Array.isArray(mejl.istorija) ? (mejl.istorija as unknown as IstorijaStavka[]) : [];
  await prisma.bankEmail.updateMany({
    where: { id: bankEmailId, status: "ceka_odobrenje" },
    data: { istorija: [...postojeca, { label: razlog, at: new Date().toISOString() }] },
  });
}

export async function pokusajAutomatskoSlanje(ulaz: UlazAutoSlanja): Promise<BankEmailStatus> {
  try {
    const biznis = await prisma.business.findUnique({ where: { id: ulaz.businessId }, include: { owner: true } });
    if (!biznis) return "ceka_odobrenje";

    const klijent = await prisma.client.findUnique({
      where: { id: ulaz.clientId },
      select: { name: true, autoSendMode: true },
    });
    const klijentMode = (klijent?.autoSendMode ?? "nasledi") as KlijentAutoSendMode;
    const efektivno = efektivnoAutoSendKlijenta(biznis.autoSendMode as AutoSendMode, klijentMode);
    const uzrok = odrediUzrokAutoSlanja(klijentMode);
    // Efektivni režim "ask" (zadatak - ovo je uobičajen, većinski slučaj): ćutanje, BEZ stavke u Istoriji -
    // pisanje razloga na svaki običan mejl bi bilo bučno za firme koje se nisu prijavile na automatizaciju.
    if (!efektivno) return "ceka_odobrenje";

    const provera = proveriUsloveAutoSlanja({
      amount: ulaz.amount,
      currency: ulaz.currency,
      invoiceId: ulaz.invoiceId,
      replyTo: ulaz.replyTo,
      senderEmail: ulaz.senderEmail,
      sifraOsnova: biznis.sifraOsnova,
      confirmedBankDomains: biznis.confirmedBankDomains,
    });
    if (!provera.ok) {
      await zabeleziRazlogBlokade(ulaz.bankEmailId, provera.razlog);
      return "ceka_odobrenje";
    }

    const satUnazad = new Date(Date.now() - 60 * 60 * 1000);
    const poslatoUSatu = await prisma.bankEmail.count({
      where: { businessId: ulaz.businessId, status: "poslato_automatski", sentAt: { gte: satUnazad } },
    });
    if (poslatoUSatu >= NAJVISE_AUTOMATSKIH_SLANJA_NA_SAT) {
      await zabeleziRazlogBlokade(ulaz.bankEmailId, RAZLOG_LIMIT);
      return "ceka_odobrenje";
    }

    // Od ovde nadalje uslovi su ispunjeni (amount/currency garantovano not-null od proveri gore - TS to ne
    // znа, zato "!" na par mesta ispod, isti obrazac kao actions.ts odobriISaljiAction).
    const fxProdatoAmount = izracunajFxProdajuAutomatski(
      biznis.fxMode as FxMode,
      biznis.fxSellPercent,
      ulaz.amount!,
      ulaz.currency!,
    );

    const prilozi = izracunajPrilozi({ invoiceNumber: ulaz.invoiceNumber, jeDinarski: ulaz.currency === "RSD" });
    // Korak 8h: ručno odobravanje (actions.ts odobriISaljiAction) sada šalje STVARNO popunjene obrasce
    // (obrasci-banke-slanje.ts). Automatsko slanje (Korak 6c) nema ulogovanog korisnika u ovom pozivu
    // (samo businessId) - prikačinjanje pravih bajtova ovde ostaje VAN OPSEGA ovog koraka (javljeno u
    // izveštaju), prilozi ostaju imena bez sadržaja - isto ponašanje kao do sada, samo prilagođen oblik.
    const priloziZaSlanje = prilozi.map((vrsta) => ({ naziv: nazivFajlaPriloga(vrsta, ulaz.invoiceNumber), bajtovi: null }));
    const posiljalac = nazivPlatiocaIliZamena("priliv", klijent?.name ?? null, ulaz.posiljaocNaziv);
    const poruka = podrazumevanaPoruka({
      amount: ulaz.amount,
      currency: ulaz.currency,
      posiljalac,
      invoiceNumber: ulaz.invoiceNumber,
      ownerName: biznis.ownerName,
    });

    try {
      await posaljiMejlBanci({
        to: ulaz.replyTo,
        cc: null, // zadatak tačka B: automatsko slanje NE šalje kopiju korisniku kao CC
        naslov: podrazumevaniNaslov(ulaz.subject),
        poruka,
        prilozi: priloziZaSlanje,
      });
    } catch {
      await zabeleziRazlogBlokade(ulaz.bankEmailId, RAZLOG_SLANJE_NIJE_USPELO);
      return "ceka_odobrenje";
    }

    const sada = new Date();
    const jeDinarski = ulaz.currency === "RSD";
    const rezultat = await oznaciMejlPoslatimAutomatski(ulaz.businessId, ulaz.bankEmailId, {
      fxProdatoAmount,
      istorija: izgradiIstorijuAutomatski({ receivedAt: ulaz.receivedAt, sada, uzrok }),
      staSamUradio: dopuniStaSamUradioAutomatski({
        postojece: ulaz.staSamUradio,
        jeDinarski,
        invoiceNumber: ulaz.invoiceNumber,
        fxProdatoAmount,
        fxMode: biznis.fxMode as FxMode,
        fxProcenat: procenatProdaje(ulaz.amount!, fxProdatoAmount),
      }),
      sada,
    });

    // "vec_poslato" (zadatak tačka E - idempotentnost): neko/nešto je u međuvremenu već preveo status
    // (teorijski, pošto je ovo jedini pisac u ovom trenutku - zadržano za buduću bezbednost). "nije_moguce"
    // (status se u međuvremenu promenio na nešto treće) - mejl ostaje kako jeste, bez nove greške ovde.
    if (rezultat.ishod !== "poslato") {
      return rezultat.ishod === "vec_poslato" ? "poslato_automatski" : "ceka_odobrenje";
    }

    // Korak 9h (zadatak tačka 5, "posle odobravanja") - best-effort, sopstveni catch (isti princip kao
    // obaveštenje ispod): nikad ne sme da pokvari već uspelo slanje koje je upravo potvrđeno gore.
    await popuniKurseveKojiNedostaju(ulaz.businessId).catch(() => {});

    // Tačka D: obaveštenje korisniku je ODVOJENO od uspeha slanja banci - pad obaveštenja NE poništava
    // slanje (samo zapis u log, zadatak).
    try {
      const iznosTekst = ulaz.amount != null && ulaz.currency ? formatNovacPunoKod(ulaz.amount, ulaz.currency) : "";
      const na = biznis.contactEmail ?? biznis.owner.email;
      await posaljiRazvojniMejl(
        na,
        `Poslao sam banci: priliv ${iznosTekst} od ${posiljalac}`,
        `Poslao sam banci dokumenta za priliv od ${iznosTekst} (${posiljalac}). Pogledaj detalje: /mejlovi-banke/${ulaz.bankEmailId}`,
      );
    } catch (greska) {
      console.error("Obaveštenje o automatskom slanju nije uspelo za mejl", ulaz.bankEmailId, greska);
    }

    return "poslato_automatski";
  } catch (greska) {
    console.error("Automatsko slanje nije uspelo (neočekivana greška) za mejl", ulaz.bankEmailId, greska);
    await zabeleziRazlogBlokade(ulaz.bankEmailId, RAZLOG_SLANJE_NIJE_USPELO).catch(() => {});
    return "ceka_odobrenje";
  }
}
