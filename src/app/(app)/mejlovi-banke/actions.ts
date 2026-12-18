"use server";

// Mejlovi banke, Korak "Mejlovi banke 4" ("Odobri i pošalji banci") - server akcije pozvane direktno iz
// klijentskih komponenti (isti princip kao posaljiFakturuAction u fakture/actions.ts - obične async
// funkcije, ne <form action>, pozivalac čita povratnu vrednost).
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { ucitajDetaljMejla } from "@/lib/bank-emails-db";
import { oznaciMejlPoslatim, oznaciMejlTrebaPomoc } from "@/lib/bank-emails-odobri-db";
import { getBusinessForUser } from "@/lib/business";
import { getAccountsForUser } from "@/lib/bank-accounts";
import { popuniKurseveKojiNedostaju } from "@/lib/kursevi";
import { potvrdiKurs } from "@/lib/bank-emails-potvrda-kursa-db";
import { validirajPotvrduKursa, type GreskePotvrdeKursa } from "@/lib/mejl-banke-potvrda-kursa";
import { ignorisiMejl, poveziSaPostojecomFakturom, posaljiOdgovorBanci } from "@/lib/bank-emails-pomoc-db";
import { resiOdlukuAutoSend } from "@/lib/bank-emails-podesavanja-db";
import type { GreskePodesavanjaSlanja } from "@/lib/mejl-banke-podesavanja";
import {
  dopuniStaSamUradio,
  izgradiIstoriju,
  izracunajFxProdatoAmountIzIzbora,
  nazivFajlaPriloga,
  validirajIznosProdaje,
  validirajOdobrenje,
  type FxIzbor,
  type GreskeForme,
} from "@/lib/mejl-banke-odobri";
import {
  dogadjajOdgovoreno,
  NAJVECA_VELICINA_PRILOGA,
  ocistiNazivFajla,
  ociscenNazivKlijenta,
  validirajBrojPriloga,
  validirajOdgovorBanci,
  validirajPrilogOdgovora,
} from "@/lib/mejl-banke-pomoc";
import { izracunajProdajuDeviza } from "@/lib/mejl-banke-dokumenti";
import { posaljiMejlBanci } from "@/lib/mail";
import { createClient } from "@/lib/clients";
import { prepoznajTipFajla } from "@/lib/file-type";
import { pripremiPravePrilogeZaSlanje, RAZLOG_NEMA_OBRASCA, RAZLOG_NEMA_POTPISA } from "@/lib/obrasci-banke-slanje";
import { nadjiPotpisFirme } from "@/lib/potpis-db";
import { popuniPraviZahtev } from "@/lib/obrasci/popuni-za-bankemail";
import { upisiSamostalnuProdaju } from "@/lib/prodaja-deviza-db";
import { validirajProdajuDeviza, podrazumevaniNaslovZahteva, type GreskeProdajeDeviza } from "@/lib/prodaja-deviza";

async function userIdIliNull(): Promise<string | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user.id ?? null;
}

export type PotvrdiKursRezultat =
  | { ok: true }
  | { ok: false; errors: GreskePotvrdeKursa }
  | { ok: false; opstaGreska: string };

// "Potvrdi i upiši" (Korak "Mejlovi banke 7c", Mb13/Mb15 -> Mb14, zadatak tačka 4) - korisnik MOŽE
// ispraviti pročitane vrednosti pre potvrde, zato se UVEK ponovo parsira/validira iz POLJA forme (ne iz
// pročitanih vrednosti već upisanih u Istoriju). Idempotentno: ako je kurs VEĆ upisan (drugi tab, dupli
// klik), vraća uspeh bez greške - potvrdiKurs (DB sloj) garantuje da se u tom slučaju ništa drugo ne upiše.
export async function potvrdiKursAction(
  id: string,
  kursTekst: string,
  dinariTekst: string,
): Promise<PotvrdiKursRezultat> {
  const userId = await userIdIliNull();
  if (!userId) return { ok: false, opstaGreska: "Nisi prijavljen." };

  const mejl = await ucitajDetaljMejla(userId, id);
  if (!mejl) return { ok: false, opstaGreska: "Mejl ne postoji." };
  if (mejl.fxKurs != null) return { ok: true };
  if (mejl.fxProdatoAmount == null) return { ok: false, opstaGreska: "Nalog ne čeka kurs." };

  const validacija = validirajPotvrduKursa(kursTekst, dinariTekst, mejl.fxProdatoAmount);
  if (!validacija.ok) return { ok: false, errors: validacija.greske };

  const rezultat = await potvrdiKurs(userId, id, {
    kurs: validacija.kurs,
    dinariPara: validacija.dinariPara,
    sada: new Date(),
  });
  if (rezultat.ishod === "nije_moguce") return { ok: false, opstaGreska: "Nalog ne čeka kurs." };

  revalidatePath("/mejlovi-banke");
  revalidatePath(`/mejlovi-banke/${id}`);
  return { ok: true };
}

export type OdobriISaljiRezultat = { ok: false; errors: GreskeForme } | { ok: false; opstaGreska: string };

// "Odobri i pošalji banci" (zadatak tačka 2) - uspeh NIKAD ne vraća vrednost (redirect() baca interni
// signal koji Next.js hvata), zato tip povratne vrednosti pokriva samo neuspeh. Idempotentnost: ako mejl
// VEĆ ima status "poslato_banci" (drugi klik, dupli zahtev), odmah preusmerava na /poslato bez ičega
// novog - ne vraća grešku niti ponovo validira formu.
export async function odobriISaljiAction(id: string, formData: FormData): Promise<OdobriISaljiRezultat> {
  const userId = await userIdIliNull();
  if (!userId) return { ok: false, opstaGreska: "Nisi prijavljen." };

  const mejl = await ucitajDetaljMejla(userId, id);
  if (!mejl) return { ok: false, opstaGreska: "Mejl ne postoji." };

  if (mejl.status === "poslato_banci") redirect(`/mejlovi-banke/${id}/poslato`);
  if (mejl.status !== "ceka_odobrenje") return { ok: false, opstaGreska: "Ovaj mejl više ne čeka odobrenje." };

  const adresa = String(formData.get("adresa") ?? "");
  const naslov = String(formData.get("naslov") ?? "");
  const poruka = String(formData.get("poruka") ?? "");
  const kopijaMeni = formData.get("kopijaMeni") === "1";
  const partijaKnjizenja = String(formData.get("partijaKnjizenja") ?? "");
  const jeDinarski = mejl.currency === "RSD";

  const errors = validirajOdobrenje(adresa, naslov, poruka, jeDinarski, partijaKnjizenja);
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  // Korak 9i-2 (zadatak tačka 1) - izbor je UVEK korisnikov, server ga ponovo validira (nikad ne veruje
  // klijentu): dinarski priliv nema ovaj izbor uopšte, uvek "proknjizi". Neispravna/nepoznata vrednost sa
  // klijenta se tretira kao "proknjizi" (najbezbednije - nikad slučajno ne pošalje Zahtev).
  const fxIzborSirovo = String(formData.get("fxIzbor") ?? "proknjizi");
  const fxIzbor: FxIzbor =
    !jeDinarski && (fxIzborSirovo === "prodaj_sve" || fxIzborSirovo === "prodaj_deo") ? fxIzborSirovo : "proknjizi";

  let fxIznosDeo: number | null = null;
  if (fxIzbor === "prodaj_deo") {
    const fxIznosProdajeSirovo = Number(formData.get("fxIznosProdaje") ?? "");
    const greskaFxIznosa = validirajIznosProdaje(fxIznosProdajeSirovo, mejl.amount);
    if (greskaFxIznosa) return { ok: false, opstaGreska: greskaFxIznosa };
    fxIznosDeo = fxIznosProdajeSirovo;
  }
  const fxProdatoAmount = izracunajFxProdatoAmountIzIzbora(fxIzbor, mejl.amount, fxIznosDeo);

  // Korak 8h (zadatak tačka 2/4): server UVEK iznova pravi PDF-ove iz SAČUVANE vrednosti (partija
  // knjiženja upravo validirana iznad, ostalo iz baze) - nikad ne prihvata gotov PDF ni vrednosti sa
  // klijenta/pregleda. Ako pravi obrazac ne može da se pripremi, ništa se ne šalje (status ostaje
  // ceka_odobrenje, korisnik vidi grešku).
  const pravePriloge = await pripremiPravePrilogeZaSlanje(
    userId,
    mejl,
    jeDinarski ? partijaKnjizenja.trim() : null,
    fxProdatoAmount,
  );
  if (!pravePriloge.ok) {
    // Korak 8h NASTAVAK 3 (zadatak tačka 2, Odluka): nema sačuvanog/prepoznatog pravog obrasca - mejl ide
    // u "Treba pomoć" (postojeći ekran) UMESTO generičke greške koja bi ostavila korisnika zaglavljenog.
    if (pravePriloge.razlog === RAZLOG_NEMA_OBRASCA) {
      await oznaciMejlTrebaPomoc(userId, id, [...mejl.staSamUradio, RAZLOG_NEMA_OBRASCA]);
      revalidatePath("/mejlovi-banke");
      revalidatePath(`/mejlovi-banke/${id}`);
      redirect(`/mejlovi-banke/${id}`);
    }
    return { ok: false, opstaGreska: pravePriloge.razlog };
  }

  const priloziZaSlanje: { naziv: string; bajtovi: Buffer | null }[] = [];
  if (mejl.invoice) priloziZaSlanje.push({ naziv: nazivFajlaPriloga("faktura", mejl.invoice.number), bajtovi: null });
  priloziZaSlanje.push(...pravePriloge.prilozi);

  try {
    await posaljiMejlBanci({
      to: adresa.trim(),
      cc: kopijaMeni ? mejl.senderEmail : null,
      naslov: naslov.trim(),
      poruka,
      prilozi: priloziZaSlanje,
    });
  } catch {
    // Status ostaje ceka_odobrenje (zadatak - ovde se dešava PRE bilo kakvog upisa u bazu), korisnik vidi
    // grešku i može da pokuša ponovo.
    return { ok: false, opstaGreska: "Slanje nije uspelo, pokušaj ponovo." };
  }

  const sada = new Date();
  const proracun =
    mejl.amount != null && fxProdatoAmount != null ? izracunajProdajuDeviza(mejl.amount, fxProdatoAmount) : null;

  // Korak 9i-2 (zadatak tačka 2, "Prodaja iz toka priliva takođe upisuje red u FxProdaja") - devizni račun
  // se bira ISTIM receptom kao u obrasci-banke-slanje.ts (valuta priliva, pa podrazumevani devizni).
  let devizniRacunId: string | null = null;
  if (fxProdatoAmount != null) {
    const racuni = await getAccountsForUser(userId);
    const devizniRacun =
      racuni.find((r) => r.type === "devizni" && r.currency === mejl.currency) ??
      racuni.find((r) => r.type === "devizni" && r.isDefault) ??
      null;
    devizniRacunId = devizniRacun?.id ?? null;
  }

  const rezultat = await oznaciMejlPoslatim(userId, id, {
    adresa: adresa.trim(),
    partijaKnjizenja: jeDinarski ? partijaKnjizenja.trim() : null,
    istorija: izgradiIstoriju({ receivedAt: mejl.receivedAt, sada, adresa: adresa.trim() }),
    staSamUradio: dopuniStaSamUradio({
      postojece: mejl.staSamUradio,
      jeDinarski,
      amount: mejl.amount,
      fxProdatoAmount,
      fxProcenat: proracun?.procenat ?? null,
    }),
    fxProdatoAmount,
    fxProdaja:
      fxProdatoAmount != null && mejl.currency
        ? { bankAccountId: devizniRacunId, iznos: fxProdatoAmount, valuta: mejl.currency, adresa: adresa.trim() }
        : undefined,
    sada,
  });

  if (rezultat.ishod === "nije_moguce") return { ok: false, opstaGreska: "Slanje nije uspelo, pokušaj ponovo." };

  // Korak 9h (zadatak tačka 5, "posle odobravanja") - best-effort, sopstveni catch (greška ovde ne sme
  // da pokvari već uspelo slanje potvrđeno gore).
  const biznis = await getBusinessForUser(userId);
  if (biznis) await popuniKurseveKojiNedostaju(biznis.id).catch(() => {});

  revalidatePath("/mejlovi-banke");
  revalidatePath(`/mejlovi-banke/${id}`);
  redirect(`/mejlovi-banke/${id}/poslato`);
}

// Mejlovi banke, Korak "Mejlovi banke 5" ("Treba mi tvoja pomoć" - Mb6/Mb7) - akcije ispod ostaju na ISTOJ
// stranici (bez redirect-a) - pozivalac (klijentska komponenta) sam radi router.refresh()/router.push()
// prema rezultatu, isti princip kao promeniIznosProdajeAction iznad.

export type KreirajKlijentaRezultat = { ok: true; clientId: string } | { ok: false; greska: string };

// Opcija 1 "Napravi fakturu za ovaj priliv", podslučaj "novi klijent" (zadatak tačka A1) - minimalna
// polja (naziv očišćen/skraćen, valuta iz mejla), validirajKlijentaPodatke (puna forma Klijenti) se
// NAMERNO ne poziva - zadatak traži "minimalna polja", adresa prazna je ovde dozvoljena po dizajnu.
// Klijent se PRAVI ovde; povezivanje mejla sa njim i sa novom fakturom se dešava kasnije, pri prvom
// čuvanju te fakture (sacuvajNacrtAction, fakture/actions.ts) - tek tad zadatak traži da se status menja.
export async function kreirajKlijentaIzMejlaAction(mejlId: string, naziv: string): Promise<KreirajKlijentaRezultat> {
  const userId = await userIdIliNull();
  if (!userId) return { ok: false, greska: "Nisi prijavljen." };

  const mejl = await ucitajDetaljMejla(userId, mejlId);
  if (!mejl) return { ok: false, greska: "Mejl ne postoji." };
  if (mejl.status !== "treba_pomoc" || !mejl.currency) return { ok: false, greska: "Ovaj mejl više ne čeka pomoć." };

  const ocisceno = ociscenNazivKlijenta(naziv);
  if (!ocisceno) return { ok: false, greska: "Naziv klijenta je prazan." };

  const klijent = await createClient(userId, {
    name: ocisceno,
    address: "",
    country: "",
    defaultCurrency: mejl.currency,
    defaultLang: "sr",
    defaultDueDays: 7,
  });
  return { ok: true, clientId: klijent.id };
}

export type PoveziRezultat = { ok: true } | { ok: false; greska: string };

// Opcija 2 "Poveži sa postojećom fakturom" (zadatak tačka A2).
export async function poveziSaPostojecomFakturomAction(mejlId: string, invoiceId: string): Promise<PoveziRezultat> {
  const userId = await userIdIliNull();
  if (!userId) return { ok: false, greska: "Nisi prijavljen." };

  const rezultat = await poveziSaPostojecomFakturom(userId, mejlId, invoiceId);
  if (!rezultat.ok) return { ok: false, greska: rezultat.razlog };

  revalidatePath("/mejlovi-banke");
  revalidatePath(`/mejlovi-banke/${mejlId}`);
  return { ok: true };
}

// Opcija 3 "Nije moj priliv" I dugme "Ignoriši mejl" za nepoznat tip priliva (zadatak tačka A3 i poslednji
// pasus tačke A) - ISTA akcija, isti status.
export async function ignorisiMejlAction(mejlId: string): Promise<PoveziRezultat> {
  const userId = await userIdIliNull();
  if (!userId) return { ok: false, greska: "Nisi prijavljen." };

  const rezultat = await ignorisiMejl(userId, mejlId);
  if (!rezultat.ok) return { ok: false, greska: "Ovaj mejl više ne čeka pomoć." };

  revalidatePath("/mejlovi-banke");
  revalidatePath(`/mejlovi-banke/${mejlId}`);
  return { ok: true };
}

export type GreskeOdgovora = { tekst?: string; prilozi?: string };
export type OdgovorBanciRezultat = { ok: true } | { ok: false; errors: GreskeOdgovora } | { ok: false; opstaGreska: string };

// Deo B "Pošalji odgovor" (zadatak tačka B) - adresa dolazi SAMO sa servera (mejl.replyTo), nikad iz
// forme. Prilozi stižu kao stvarni File objekti (FormData "prilog", može više) - stvaran sadržaj odlučuje
// tip (prepoznajTipFajla), ne deklarisani MIME/ekstenzija; bajtovi se čitaju SAMO da se prepoznaju, NIKAD
// se ne čuvaju (zaštićeno skladište ne postoji još - zadatak).
export async function posaljiOdgovorBanciAction(mejlId: string, formData: FormData): Promise<OdgovorBanciRezultat> {
  const userId = await userIdIliNull();
  if (!userId) return { ok: false, opstaGreska: "Nisi prijavljen." };

  const mejl = await ucitajDetaljMejla(userId, mejlId);
  if (!mejl) return { ok: false, opstaGreska: "Mejl ne postoji." };

  if (mejl.status === "poslato_banci") return { ok: true };
  if (mejl.status !== "treba_pomoc") return { ok: false, opstaGreska: "Ovaj mejl više ne čeka pomoć." };

  const tekst = String(formData.get("tekst") ?? "");
  const greskaTeksta = validirajOdgovorBanci(tekst);
  if (greskaTeksta) return { ok: false, errors: { tekst: greskaTeksta } };

  const fajlovi = formData.getAll("prilog").filter((f): f is File => f instanceof File && f.size > 0);
  const greskaBroja = validirajBrojPriloga(fajlovi.length);
  if (greskaBroja) return { ok: false, errors: { prilozi: greskaBroja } };

  const prilozi: { naziv: string; velicina: number }[] = [];
  for (const fajl of fajlovi) {
    if (fajl.size > NAJVECA_VELICINA_PRILOGA) {
      return { ok: false, errors: { prilozi: `"${fajl.name}" je preko 10 MB, nije dodat.` } };
    }
    const bajtovi = Buffer.from(await fajl.arrayBuffer());
    const prepoznat = prepoznajTipFajla(bajtovi);
    const greska = validirajPrilogOdgovora({
      naziv: fajl.name,
      velicina: fajl.size,
      prepoznatTip: prepoznat.ok ? prepoznat.tip : null,
    });
    if (greska) return { ok: false, errors: { prilozi: greska } };
    prilozi.push({ naziv: ocistiNazivFajla(fajl.name), velicina: fajl.size });
  }

  try {
    await posaljiMejlBanci({
      to: mejl.replyTo,
      cc: null,
      naslov: `Re: ${mejl.subject}`,
      poruka: tekst,
      // Van opsega Koraka 8h (ovo je "Treba mi tvoja pomoć" odgovor banci, korisnikov SOPSTVENI prilog,
      // ne popunjen obrazac) - bajtovi se i dalje ne čuvaju/prosleđuju ovde, isto ponašanje kao do sada.
      prilozi: prilozi.map((p) => ({ naziv: p.naziv, bajtovi: null })),
    });
  } catch {
    return { ok: false, opstaGreska: "Slanje nije uspelo, pokušaj ponovo." };
  }

  const sada = new Date();
  const rezultat = await posaljiOdgovorBanci(userId, mejlId, {
    tekst,
    istorija: [dogadjajOdgovoreno(sada)],
    prilozi,
    sada,
  });
  if (!rezultat.ok) return { ok: false, opstaGreska: "Slanje nije uspelo, pokušaj ponovo." };

  revalidatePath("/mejlovi-banke");
  revalidatePath(`/mejlovi-banke/${mejlId}`);
  return { ok: true };
}

// Korak 6b (Mb9/PhMb9, prozor "Kako da obrađujem mejlove banke?") - useActionState (isti obrazac kao
// sacuvajPodesavanjaSlanjaAction, podesavanja/actions.ts). "zatvoreno" postaje true posle BILO KOG uspešnog
// klika (i "Uključi" i "Ostavi") - pozivalac to koristi da sakrije prozor bez čekanja na router.refresh.
export type OdlukaStanje = {
  greske: GreskePodesavanjaSlanja;
  zatvoreno: boolean;
};

export async function odluciAutoSendAction(_prethodnoStanje: OdlukaStanje, formData: FormData): Promise<OdlukaStanje> {
  const userId = await userIdIliNull();
  if (!userId) redirect("/prijava");

  const akcija = String(formData.get("akcija") || "");

  const rezultat =
    akcija === "ukljuci"
      ? await resiOdlukuAutoSend(userId, {
          akcija: "ukljuci",
          autoSendMode: String(formData.get("autoSendMode") || ""),
          fxMode: String(formData.get("fxMode") || ""),
        })
      : await resiOdlukuAutoSend(userId, { akcija: "ostavi" });

  if (!rezultat.ok) return { greske: rezultat.greske, zatvoreno: false };

  revalidatePath("/mejlovi-banke");
  return { greske: {}, zatvoreno: true };
}

// Korak 9i-2 ("Prodaj devize", Mb27-30, zadatak tačka 2) - SAMOSTALNA prodaja, nije vezana za konkretan
// priliv. "iznosPara" dolazi sa klijenta VEĆ u najmanjoj jedinici valute (para/centi, isti oblik kao
// BankEmail.amount/FxProdaja.iznos) - klijent parsira korisnikov unos ("500,00") pre slanja, isti princip
// kao fxIznosUnos na ekranu odobravanja (OdobriEkran.tsx).
export type ProdajaDevizaRezultat =
  | { ok: true; iznos: number; valuta: string; adresa: string }
  | { ok: false; errors: GreskeProdajeDeviza }
  | { ok: false; opstaGreska: string };

export async function posaljiSamostalnuProdajuDevizaAction(formData: FormData): Promise<ProdajaDevizaRezultat> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, opstaGreska: "Nisi prijavljen." };
  const userId = session.user.id;

  const racunId = String(formData.get("racunId") ?? "");
  const iznosPara = Number(formData.get("iznosPara") ?? "");
  const adresa = String(formData.get("adresa") ?? "");
  const naslov = String(formData.get("naslov") ?? "");
  const poruka = String(formData.get("poruka") ?? "");
  const kopijaMeni = formData.get("kopijaMeni") === "1";

  const errors = validirajProdajuDeviza({ racunId, iznos: iznosPara, adresa });
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const racuni = await getAccountsForUser(userId);
  const racun = racuni.find((r) => r.id === racunId && r.type === "devizni");
  if (!racun) return { ok: false, opstaGreska: "Devizni račun ne postoji." };
  const rsdRacun = racuni.find((r) => r.type === "RSD" && r.isDefault) ?? racuni.find((r) => r.type === "RSD") ?? null;
  if (!rsdRacun) return { ok: false, opstaGreska: "Firma nema podrazumevani dinarski račun." };

  const biznis = await getBusinessForUser(userId);
  if (!biznis) return { ok: false, opstaGreska: "Firma ne postoji." };
  // Isti uslov kao obrasci-banke-slanje.ts (Zahtev za devizni priliv) - bez telefona nema šta da se upiše
  // na obrazac, slanje se blokira umesto da ode polupopunjeno.
  if (!biznis.phone?.trim()) {
    return {
      ok: false,
      opstaGreska: "Firmi nedostaje telefon - unesi ga u Podešavanja → Profil i firma pre slanja.",
    };
  }

  const potpisPng = await nadjiPotpisFirme(userId);
  if (!potpisPng) return { ok: false, opstaGreska: RAZLOG_NEMA_POTPISA };

  const rezultatZahteva = await popuniPraviZahtev({
    naziv: biznis.name,
    telefon: biznis.phone,
    maticniBroj: biznis.mb,
    iznosPara,
    valuta: racun.currency,
    deviznRacun: racun.iban,
    tekuciRacun: rsdRacun.number,
    datum: new Date(),
    potpisPng,
  });
  if (!rezultatZahteva.ok) return { ok: false, opstaGreska: rezultatZahteva.razlog };

  try {
    await posaljiMejlBanci({
      to: adresa.trim(),
      cc: kopijaMeni ? session.user.email : null,
      naslov: naslov.trim() || podrazumevaniNaslovZahteva(),
      poruka,
      prilozi: [{ naziv: nazivFajlaPriloga("prodaja", null), bajtovi: rezultatZahteva.pdf }],
    });
  } catch {
    return { ok: false, opstaGreska: "Slanje nije uspelo, pokušaj ponovo." };
  }

  const sada = new Date();
  const upis = await upisiSamostalnuProdaju(userId, {
    bankAccountId: racun.id,
    iznos: iznosPara,
    valuta: racun.currency,
    adresa: adresa.trim(),
    sada,
  });
  if (!upis.ok) return { ok: false, opstaGreska: "Zahtev je poslat banci, ali upis u istoriju nije uspeo." };

  revalidatePath("/mejlovi-banke");
  revalidatePath("/mejlovi-banke/prodaj-devize");
  return { ok: true, iznos: iznosPara, valuta: racun.currency, adresa: adresa.trim() };
}
