// Korak "Mejlovi banke 8h" (zadatak tačka 1: "Poznate Erste verzije upiši kao početni sadržaj (seed u
// kodu, idempotentno)") - mapa je izračunata JEDNOM (stvaran AI poziv nad pravim primerkom, van gita) i
// ovde upisana kao OBIČAN JSON, BEZ ličnih podataka (mapa-obrasca.ts: "obrazloženje" je po dizajnu
// strukturno, "cilj" su samo koordinate/imena polja - nikad vrednost koju je neko upisao na obrazac).
// upisiSeedPoznatihObrazaca() je idempotentan (create samo ako otisak još ne postoji - ako je AI/korisnik
// kasnije osvežio mapu za isti otisak, seed je ne prepisuje nazad).
import { prisma } from "../prisma";
import type { MapaObrasca } from "./mapa-obrasca";

type SeedStavka = { fingerprint: string; tip: MapaObrasca["vrsta"]; mapa: MapaObrasca };

// Izračunato JEDNOM (stvaran AI poziv, mapirajObrazac) nad pravim primercima iz test-mejlovi/obrasci/
// (van gita): devizno obaveštenje ("Devizni prilivi pravna lica-FT25268NZ317.pdf"), dinarsko obaveštenje
// ("Priliv 485012.pdf"), i sopstveni očišćen Zahtev šablon (sabloni/zahtev-prenos-novi.pdf, već bez ličnih
// podataka - videti izveštaj). Otisci su izračunati POPRAVLjENIM algoritmom (izgledaPromenljivaVrednost,
// plan-obrasca.ts) - dokazano stabilni na DRUGI primerak istog obrasca (obrasci-pravi-primeri.test.ts).
export const POZNATI_OBRASCI_SEED: SeedStavka[] = [
  {
    fingerprint: "348ac2049b225aeecdfa0e797d6118d897a28e73dad35abaea3051f31580a1c6",
    tip: "obavestenje_devizno",
    mapa: {
      vrsta: "obavestenje_devizno",
      vrstaPredlogAi: "obavestenje_devizno",
      uloge: {
        sifra_osnova: {
          cilj: { tip: "polje", ime: "FIELD_0a401e9f-a722-4084-a99e-cdea62294426" },
          pouzdanost: 0.93,
          obrazlozenje: "Prvi red tabele, prva kolona ispod natpisa 'ŠIFRA OSNOVA'",
        },
        broj_fakture: {
          cilj: { tip: "polje", ime: "FIELD_be55a25e-fe46-48fd-90cd-b803bc842028" },
          pouzdanost: 0.93,
          obrazlozenje: "Prvi red tabele, druga kolona ispod natpisa 'BROJ FAKTURE'",
        },
        godina_fakture: {
          cilj: { tip: "polje", ime: "FIELD_cd013504-bd91-4c44-a73b-a6e8dddda196" },
          pouzdanost: 0.93,
          obrazlozenje: "Prvi red tabele, treća kolona ispod natpisa 'GODINA FAKTURE'",
        },
        neto_iznos: {
          cilj: { tip: "polje", ime: "FIELD_48515198-399a-4bb2-858e-11b9235e09a9" },
          pouzdanost: 0.95,
          obrazlozenje: "Široko polje desno od natpisa 'Neto iznos u valuti naplate' u redu ispod tabele",
        },
        naziv: { cilj: null, pouzdanost: 0, obrazlozenje: "Obaveštenje o prilivu nema ovu ulogu" },
        telefon: { cilj: null, pouzdanost: 0, obrazlozenje: "Obaveštenje o prilivu nema ovu ulogu" },
        maticni_broj: { cilj: null, pouzdanost: 0, obrazlozenje: "Obaveštenje o prilivu nema ovu ulogu" },
        iznos: { cilj: null, pouzdanost: 0, obrazlozenje: "Obaveštenje o prilivu nema ovu ulogu" },
        valuta: { cilj: null, pouzdanost: 0, obrazlozenje: "Obaveštenje o prilivu nema ovu ulogu" },
        devizni_racun: { cilj: null, pouzdanost: 0, obrazlozenje: "Obaveštenje o prilivu nema ovu ulogu" },
        tekuci_racun: { cilj: null, pouzdanost: 0, obrazlozenje: "Obaveštenje o prilivu nema ovu ulogu" },
        datum_zahteva: { cilj: null, pouzdanost: 0, obrazlozenje: "Obaveštenje o prilivu nema ovu ulogu" },
        partija_knjizenja: {
          cilj: { tip: "polje", ime: "FIELD_cb00b2bd-b538-46ab-a696-6b0c09b53091" },
          pouzdanost: 0.92,
          obrazlozenje: "Polje desno od natpisa 'Priliv knjižiti na deviznu/dinarsku partiju:'",
        },
        potpis: {
          cilj: { tip: "polje", ime: "FIELD_f469f885-b190-42f3-8859-6f91dd86dd3a" },
          pouzdanost: 0.88,
          obrazlozenje: "Polje iznad natpisa 'KORISNIK PRILIVA (pečat i potpis)' pri dnu strane",
        },
      },
    },
  },
  {
    fingerprint: "a1b371b3aaad1b7af1ca24a8a2883fce28b7bb681933ae54ad0415ec67683c0f",
    tip: "obavestenje_dinarsko",
    mapa: {
      vrsta: "obavestenje_dinarsko",
      vrstaPredlogAi: "obavestenje_devizno",
      uloge: {
        sifra_osnova: {
          cilj: { tip: "tacka", stranica: 0, x: 24.5, y: 415.18, sirina: 44.67, visina: 23.67 },
          pouzdanost: 0.93,
          obrazlozenje: "Prva prazna ćelija u redu ispod zaglavlja kolone 'Šifra osnova'",
        },
        broj_fakture: {
          cilj: { tip: "tacka", stranica: 0, x: 69.17, y: 415.18, sirina: 82.33, visina: 23.67 },
          pouzdanost: 0.93,
          obrazlozenje: "Prva prazna ćelija ispod zaglavlja kolone 'Broj fakture'",
        },
        godina_fakture: {
          cilj: { tip: "tacka", stranica: 0, x: 151.5, y: 415.18, sirina: 60.67, visina: 23.67 },
          pouzdanost: 0.93,
          obrazlozenje: "Prva prazna ćelija ispod zaglavlja kolone 'Godina fakture'",
        },
        neto_iznos: {
          cilj: { tip: "tacka", stranica: 0, x: 141.67, y: 320.35, sirina: 416.67, visina: 23.67 },
          pouzdanost: 0.85,
          obrazlozenje:
            "Desno od natpisa 'Neto iznos u valuti naplate' u posebnom redu ispod tabele stavki; kolone bruto/smanjenje ostaju prazne",
        },
        naziv: {
          cilj: null,
          pouzdanost: 0,
          obrazlozenje: "Uloga pripada zahtevu za prodaju deviza, a ovaj obrazac je obaveštenje o prilivu",
        },
        telefon: { cilj: null, pouzdanost: 0, obrazlozenje: "Obrazac nema tu ulogu" },
        maticni_broj: { cilj: null, pouzdanost: 0, obrazlozenje: "Obrazac nema tu ulogu" },
        iznos: { cilj: null, pouzdanost: 0, obrazlozenje: "Obrazac nema tu ulogu; iznos priliva je već odštampan" },
        valuta: { cilj: null, pouzdanost: 0, obrazlozenje: "Obrazac nema tu ulogu" },
        devizni_racun: { cilj: null, pouzdanost: 0, obrazlozenje: "Obrazac nema tu ulogu" },
        tekuci_racun: { cilj: null, pouzdanost: 0, obrazlozenje: "Obrazac nema tu ulogu" },
        datum_zahteva: { cilj: null, pouzdanost: 0, obrazlozenje: "Uloga pripada zahtevu za prodaju deviza" },
        partija_knjizenja: {
          cilj: { tip: "tacka", stranica: 0, x: 194.67, y: 264.68, sirina: 363.67, visina: 20.67 },
          pouzdanost: 0.88,
          obrazlozenje: "Desno od natpisa 'Priliv knjižiti na deviznu/dinarsku partiju:'",
        },
        potpis: {
          cilj: { tip: "tacka", stranica: 0, x: 403, y: 74.35, sirina: 150, visina: 34 },
          pouzdanost: 0.8,
          obrazlozenje: "Ispod natpisa 'Korisnik priliva:' gde idu pečat i potpis",
        },
      },
    },
  },
  {
    fingerprint: "f37138ab0035bb2356e1d472076ac596e324c1f165e51028bcf4145f9f599717",
    tip: "zahtev_prodaja_deviza",
    mapa: {
      vrsta: "zahtev_prodaja_deviza",
      vrstaPredlogAi: "zahtev_prodaja_deviza",
      uloge: {
        sifra_osnova: { cilj: null, pouzdanost: 0, obrazlozenje: "Obrazac je zahtev za prenos deviza, nema te uloge" },
        broj_fakture: { cilj: null, pouzdanost: 0, obrazlozenje: "Obrazac nema ovu ulogu" },
        godina_fakture: { cilj: null, pouzdanost: 0, obrazlozenje: "Obrazac nema ovu ulogu" },
        neto_iznos: { cilj: null, pouzdanost: 0, obrazlozenje: "Obrazac nema ovu ulogu" },
        naziv: {
          cilj: { tip: "polje", ime: "Naziv" },
          pouzdanost: 0.97,
          obrazlozenje: "Polje 'Naziv' pored natpisa 'Naziv:'",
        },
        telefon: {
          cilj: { tip: "polje", ime: "Kontakt telefon" },
          pouzdanost: 0.97,
          obrazlozenje: "Polje 'Kontakt telefon' pored natpisa 'Kontakt telefon:'",
        },
        maticni_broj: {
          cilj: { tip: "polje", ime: "fill_3" },
          pouzdanost: 0.93,
          obrazlozenje: "Polje fill_3 pored natpisa 'Matični broj:' (y=590)",
        },
        iznos: {
          cilj: { tip: "polje", ime: "Iznos" },
          pouzdanost: 0.97,
          obrazlozenje: "Polje 'Iznos' pored natpisa 'Iznos:'",
        },
        valuta: {
          cilj: { tip: "polje", ime: "Valuta" },
          pouzdanost: 0.97,
          obrazlozenje: "Polje 'Valuta' pored natpisa 'Valuta:'",
        },
        devizni_racun: {
          cilj: { tip: "polje", ime: "fill_6" },
          pouzdanost: 0.93,
          obrazlozenje: "Polje fill_6 pored natpisa 'Broj deviznog računa:' (y=402)",
        },
        tekuci_racun: {
          cilj: { tip: "polje", ime: "Broj konta" },
          pouzdanost: 0.93,
          obrazlozenje: "Polje 'Broj konta' pored natpisa 'Broj tekućeg računa:' (y=362)",
        },
        datum_zahteva: {
          cilj: { tip: "polje", ime: "fill_8" },
          pouzdanost: 0.93,
          obrazlozenje: "Polje fill_8 pored natpisa 'Datum zahteva:' (y=321)",
        },
        partija_knjizenja: { cilj: null, pouzdanost: 0, obrazlozenje: "Obrazac nema ovu ulogu" },
        potpis: {
          cilj: { tip: "polje", ime: "001" },
          pouzdanost: 0.8,
          obrazlozenje: "Polje '001' iznad natpisa 'Pečat i potpis odgovornog lica'",
        },
      },
    },
  },
];

export async function upisiSeedPoznatihObrazaca(): Promise<void> {
  for (const stavka of POZNATI_OBRASCI_SEED) {
    await prisma.formTemplate.upsert({
      where: { fingerprint: stavka.fingerprint },
      create: { fingerprint: stavka.fingerprint, tip: stavka.tip, mapa: stavka.mapa as object, izvor: "seed" },
      update: {}, // ne prepisuje postojeći red (npr. osvežen stvarnim AI pozivom posle seed-a)
    });
  }
}
