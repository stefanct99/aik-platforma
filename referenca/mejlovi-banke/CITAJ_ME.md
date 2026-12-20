# Mejlovi banke: paket frejmova

Svaki .dc.html sadrzi OBE teme (svetlu i tamnu) jednog ekrana, jednu pored druge. Desktop 1440 px, telefon 365 px.

## Mapa frejmova (desktop)
- Mb1: lista mejlova (filteri Sve / Ceka tebe / Obradjeno / Problemi) + kartica "Tvoja adresa za prijem"
- Mb2: prazno stanje (3 koraka)
- Mb3: detalj, status "Ceka tvoje odobrenje"
- Mb4: ekran "Odobri i posalji banci" (KORAK 4, ne sada)
- Mb5: potvrda "Dokumenta su poslata banci" (KORAK 4, ne sada)
- Mb6: detalj, status "Treba mi tvoja pomoc" nepoznat posiljalac (KORAK 5, ne sada)
- Mb7: detalj "Zahtev za dodatni dokument" (KORAK 5, ne sada)
- Mb8: Podesavanja slanja (KORAK 6, ne sada)
- Mb9: prozor "Kako da obradjujem mejlove banke?" (KORAK 6, ne sada)
- Mb10: detalj, "Poslato automatski", dinarski priliv
- Mb11: detalj, "Poslato automatski", devizni priliv sa prodajom deviza
- Mb12: odobravanje sa prodajom deviza (KORAK 4, ne sada)
- Mb13: detalj naloga, banka je javila kurs, kartica "Prodaja deviza" u rezimu potvrde (KORAK 7c)
- Mb14: isti detalj posle potvrde, kurs i dinari upisani, Istorija ima "Kurs upisan" (KORAK 7c)
- Mb15: banka je odgovorila ali AI nije procitao kurs, prazna polja za rucni unos, dugme "Potvrdi i upisi" neaktivno (KORAK 7c)
- Svi desktop frejmovi su visine 1040 px (najveca potrebna, Mb13 do Mb15). Mb1 do Mb12 su podignuti sa 1010 samo radi ujednacavanja, sadrzaj im je isti.

## Telefon
- PhMb1: lista, PhMb2: prazno stanje, PhMb3: detalj "Ceka tvoje odobrenje"
- PhMb4: "Odobri i posalji banci" (KORAK 4), PhMb12: isto sa prodajom deviza (KORAK 4), PhMb5: potvrda "Dokumenta su poslata banci" (KORAK 4)
- Svi telefonski frejmovi su visine 2200 px (najveca potrebna, PhMb13 do PhMb15). Ostali su podignuti sa 1950 samo radi ujednacavanja, sadrzaj im je isti.
- PhMb13, PhMb14, PhMb15: isto kao Mb13 do Mb15 na telefonu (KORAK 7c). Polja Kurs i Dobijeno u dinarima su jedno ispod drugog (visina 44 px), dugmad su pune sirine visine 48 px.
- Mb11 i PhMb11: stara recenica "Prodao sam ceo priliv, a dinari su na tvom racunu" zamenjena sa "Poslao sam banci nalog da proda ceo priliv. Dinare upisujem kad banka javi kurs." (usklađeno sa aplikacijom od koraka 7a).
- PhMb6: detalj "Treba mi tvoja pomoc" (nepoznat posiljalac, KORAK 5), PhMb7: detalj "Zahtev za dodatni dokument" (KORAK 5). Napomena: u PhMb6 se naziv klijenta u izboru skracuje tri tacke, dugmad su pune sirine visine 48 px.
- PhMb8: Podesavanja slanja (KORAK 6), PhMb9: prozor "Kako da obradjujem mejlove banke?" (KORAK 6, na telefonu ceo ekran bez gornje i donje trake i bez spoljne kartice), PhMb10: "Poslato automatski", dinarski priliv, PhMb11: "Poslato automatski", devizni priliv sa prodajom deviza.
- Napomene za PhMb8 do PhMb11: kartice na PhMb8 idu redom stigne mejl, devizni priliv, izuzeci po klijentu, adresa za prijem; adresa za prijem se skracuje tri tacke; u kartici "Poslato banci" naziv je iznad vrednosti (adresa banke je preduga za isti red), a u "Prodaja deviza" naziv i vrednost su u istom redu.
- Napomene za KORAK 4: na telefonu se naslov mejla u polju "Naslov" skracuje tri tacke (ne lomi se), PhMb5 je poravnat uz vrh, a vremenska linija ima "Poslato banci" bez adrese. Vrednosti "Osnov priliva", "Sifra osnova" i racun u papirima su primeri iz frejmova, u aplikaciji vazi "Nije uneto" dok se ne uvede sifrarnik.

## Stavke radjene u KORAKU 1
Mb1, Mb2, Mb3, Mb10, Mb11 (samo prikaz), PhMb1, PhMb2, PhMb3. Sve ostalo ne dirati.

## Obrasci za banku: sifra osnova i potpis (KORAK 8d/8f, frejmovi pre koda)
- Mb16: Podesavanja slanja sa novom karticom "Obrasci za banku" (Sifra osnova 302 kao polje, Potpis "Jos nije dodat" + dugme "Dodaj potpis"). Kartica je poslednja u levoj koloni, ispod "Izuzeci po klijentu". PhMb16: ista kartica na telefonu, posle "Tvoja adresa za prijem".
- Mb17: prozor "Dodaj potpis", izbor "Ukucaj ime": polje za ime i prezime, 4 stila rukopisa (2 x 2), izabran prvi, dugmad "Sacuvaj potpis" i "Otkazi". PhMb17: isto na telefonu, stilovi jedan ispod drugog, dugmad pune sirine 48 px.
- Mb18: isti prozor, izbor "Nacrtaj": belo platno 200 px sa isprekidanom osnovnom linijom, nacrtan potpis, dugmad "Sacuvaj potpis", "Obrisi", "Otkazi". PhMb18: isto na telefonu.
- Mb19: kartica "Obrasci za banku" sa sacuvanim potpisom (mali pregled na belom papiru, "Promeni", "Ukloni"). PhMb19: isto na telefonu.
- Potpis se uvek prikazuje tamnoplavom tintom na belom "papiru", i u tamnoj temi, jer tako izlazi na obrascu banke.
- Stilovi rukopisa su Dancing Script, Caveat, Sacramento i Allura (sve OFL, ucitavaju se sa Google Fonts u frejmu). Konacan izbor 4 stila se potvrdjuje pri izradi koda.
- Frejmovi su visine 1040 (desktop) i 2200 (telefon), kao ostali. Mb1 do Mb15 i PhMb1 do PhMb15 nisu menjani.

## Rucno povezivanje priliva sa fakturom (KORAK 8e, frejmovi pre koda)
Osnova je Mb6/PhMb6 (priliv bez fakture, "Sta da uradim?"). Menja se samo izbor "Povezi sa postojecom fakturom": kad je izabran, otvara se lista svih otvorenih faktura (koje cekaju uplatu).
- Mb20: izabrano "Povezi sa postojecom fakturom", nista nije izabrano u listi, dugme "Nastavi" neaktivno. PhMb20: isto na telefonu.
- Mb21: izabrana faktura u istoj valuti (25/26-12, isti iznos), ispod liste recenica sta se desi ("Priliv od 1.250,00 EUR knjizim uz fakturu 25/26-12 i oznacavam je kao placenu."). PhMb21: isto.
- Mb22: izabrana faktura u drugoj valuti (dolari, a priliv je u evrima): oznaka "Druga valuta" i upozorenje "Faktura je u dolarima, a priliv je u evrima. Proveri da li je to prava faktura." PhMb22: isto.
- Mb23: nema nijedne otvorene fakture: "Nemas nijednu fakturu koja ceka uplatu. Izaberi "Napravi fakturu za ovaj priliv"." PhMb23: isto.
Pravila liste:
- Prikazuju se SVE otvorene fakture, poredjane po podudaranju, najbolje prve. Oznaka uz red objasnjava zasto: "Isti klijent" (posiljalac priliva je klijent fakture), "Isti iznos", "Druga valuta" (upozorenje, zuto). Najvise jedna oznaka po redu; "Druga valuta" ima prednost.
- Nikad automatsko povezivanje: uvek se bira rucno i potvrdjuje sa "Nastavi".
- Faktura u drugoj valuti se pokazuje, ali uz upozorenje.
- Posle "Nastavi" ide isti tok kao dosad (priliv se knjizi, faktura placena, Istorija).
- Desktop: jedan red po fakturi (broj, klijent, oznaka, iznos). Telefon: broj i iznos u prvom redu, klijent i oznaka u drugom.
- Frejmovi su visine 1040 (desktop) i 2200 (telefon). Brojevi, klijenti i iznosi su izmisljeni primeri.

## Povezivanje obrazaca banke (KORAK 8g)
Pravo prepoznavanje PDF obrazaca banke (src/lib/obrasci/) namerno NIJE povezano u ovom koraku - aplikacija
i dalje sama sastavlja svoja dva dokumenta iz podataka priliva/firme/klijenta (isti princip kao Mb4/Mb12),
bez čitanja stvarnog PDF-a banke. Odluka o tome KADA/DA LI povezati pravo prepoznavanje ostaje za kasnije.

- Mb4/Mb12 tab "Raspored priliva" preimenovan u "Obaveštenje" (naslov papira "OBAVEŠTENJE O PRILIVU",
  fajl "Obaveštenje o prilivu.pdf"). Tab "Prodaja deviza" preimenovan u "Zahtev za prodaju deviza" (fajl
  "Zahtev za prodaju deviza.pdf") - SAMO naziv taba/fajla; sam papir i dalje ima naslov "NALOG ZA PRODAJU
  DEVIZA" (bez izmene, isti PDF koji banka prepoznaje).
- Za DEVIZNI priliv se obrazac "Zahtev za prodaju deviza" UVEK prilaže uz "Obaveštenje" (ranije samo kad je
  postojala stvarna prodaja/fxProdatoAmount) - banka ga traži uz svaki devizni priliv, bez obzira da li se
  nešto prodaje ili knjiži u celosti (proknjizi).
- Novo polje "Partija knjiženja" (tekstualno, slobodan unos) na ekranu "Odobri i pošalji banci" (Mb4/Mb12,
  desktop i telefon) - vidljivo i OBAVEZNO samo za DINARSKI priliv (devizni ga nema, polje ostaje prazno/
  nepostojeće na papiru). Bez unosa, ručno I automatsko slanje su blokirani uz jasnu poruku. Upisuje se na
  Income (kolona Income.partijaKnjizenja, migracija 20261214220430_korak_8g_partija_knjizenja) tek pri
  slanju - nikad izmišljena, nikad unapred popunjena.
- Posledica: DINARSKI priliv više NIKAD ne može da ode automatskim slanjem (partija knjiženja zahteva
  ručni unos korisnika) - uvek ide na ručno odobravanje, čak i kad je "Šaljem automatski" uključeno za tu
  firmu/klijenta.
- Šifra osnova (već postoji po firmi, podrazumevano "302") je sada i uslov za automatsko slanje - prazna/
  samo-razmaci šifra osnova blokira automatsko slanje istom logikom kao ostali nedostajući podaci.
- Adresa banke ("Za") se više ne uzima direktno iz mejla, nego se IZVODI iz domena pošiljaoca/adrese za
  odgovor (src/lib/mejl-banke-auto-slanje.ts, izvediAdresuZaObrazac): devizni ide na
  "devizniprilivi@<domen>", dinarski na "nbnerezidni@<domen>" (uz napomenu o roku od 5 radnih dana za
  dinarski u podrazumevanoj poruci). Ovo radi za BILO KOJU banku, nije tvrdo kodirano za jednu. Ako iz
  mejla ne može pouzdano da se izvuče tačno jedna adresa/domen, priliv ide direktno u "Treba pomoć" (ranije
  je ovo bilo poznato tek kasnije, na nivou automatskog slanja).
  **ISPRAVLJENO u Koraku 9i-1 (videti dopunu ispod, 2026-12-18) - "devizniprilivi@"/"nbnerezidni@" su bile
  PRETPOSTAVKE (slučajno tačne za Erste), NE opšte pravilo; adresa se sad ČITA iz teksta mejla.**
- Nepoznat/neprepoznat obrazac i dalje ide u "Treba pomoć" (postojeći tok, nepromenjen u ovom koraku).

### Verifikacija pre commita (dopuna 2026-12-15)
- Automatsko slanje ide SAMO na domen banke koji je korisnik VEĆ ručno odobrio bar jednom ranije
  (Business.confirmedBankDomains, migracija 20261214234328_korak_8g_potvrdjeni_domeni_banke) - nikad na
  domen viđen prvi put, čak i kad su svi ostali uslovi ispunjeni. Ručno "Odobri i pošalji banci" trajno
  upisuje domen iz "Za" adrese pri svakom uspešnom slanju (bez dupliranja). Prvi priliv sa nove banke
  UVEK ide na ručno odobravanje bez obzira na uključeno "Šaljem automatski"; svaki sledeći sa istog
  domena već se kvalifikuje.
### Otvorene stavke (nisu rešene, samo zabeležene - 2026-12-15)
(a) **Autentičnost pošiljaoca.** SPF/DKIM/DMARC (ili ekvivalentna provera) NE POSTOJI nigde u projektu -
    servis koji stvarno prima mejlove još nije povezan (src/app/api/prijem-mejla/route.ts, TeloPrijemaMejla
    u src/lib/prijem-mejla-db.ts nema takvo polje). Mora se rešiti PRE nego što pravi servis za prijem
    mejlova zaživi. `Business.confirmedBankDomains` (iznad) je samo DODATNI sloj - ne zamena za proveru
    autentičnosti pošiljaoca.
(b) **Pravo prepoznavanje obrazaca.** `src/lib/obrasci/` i pamćenje prepoznatog obrasca po otisku (po
    firmi) nisu povezani - aplikacija i dalje sama sastavlja svoja dva dokumenta (gore). Stefan želi
    DINAMIČNO, AI prepoznavanje obrazaca BILO KOJE banke (ne fiksan skup) - ostaje u planu, nije ugrađeno.
(c) **Vidljivost razloga blokade (dinarski, automatsko slanje).** Kad je "Šaljem automatski" uključeno a
    stigne dinarski priliv, proveriUsloveAutoSlanja ga blokira i razlog upisuje u BankEmail.istorija, ali
    ta stavka se NIGDE generički ne prikazuje (DetaljMejlaDesktop/Telefon.tsx čita iz istorije samo par
    SPECIFIČNIH polja). Korisnik vidi običan "Čeka tvoje odobrenje" ekran, BEZ poruke da je automatsko
    slanje preskočeno baš zbog dinarskog priliva. Treba OKVIR (gde/kako se razlog blokade uopšte prikazuje
    korisniku, za SVE razloge blokade, ne samo ovaj) PRE nego što se ovo implementira - nije urađeno.

## Korak 8h (popunjavanje PRAVIH obrazaca banke) - U TOKU (2026-12-15)

Cilj: banci se šalje PRAVI obrazac koji je banka poslala (popunjen), ne dokument koji aplikacija sama
sastavlja. Motor za ovo (`src/lib/obrasci/`, Korak 8c) je bio napisan ali nigde pozvan - ovaj korak ga
POVEZUJE. Trenutno stanje (nije dovršeno, videti otvorene stavke ispod):

### Urađeno i dokazano
- **Otisak (fingerprint) sada je STABILAN preko različitih primeraka ISTOG obrasca.** Izmereno na pravim
  primercima (test-mejlovi/obrasci/, van gita): stari otisak (samo skidanje cifara) je davao RAZLIČIT
  otisak za dva prava primerka ISTOG obrasca - i za devizno obaveštenje (AcroForm) i za dinarsko
  (ravan PDF) - jer stranični tekst van AcroForm polja (bankin referentni broj, pošiljaočevo ime i sl.)
  takođe varira po transakciji. Ispravka: `izgledaPromenljivaVrednost` (plan-obrasca.ts) isključuje iz
  otiska svaki natpis koji STRUKTURNO (dužina, oblik slova, interpunkcija - NIKAD sadržaj/rečnik) liči na
  promenljiv podatak. Dokazano (trajni test, obrasci-pravi-primeri.test.ts): dva prava primerka devizno
  obaveštenja → isti otisak; dva prava primerka dinarsko obaveštenje → isti otisak; devizno vs dinarsko →
  različit otisak.
- **Čuvanje sirovih bajtova pravog PDF priloga** (preduslov - ranije su se bajtovi koristili SAMO u
  memoriji za AI čitanje i odmah odbacivali, nikad sačuvani). Novo polje `BankEmailAttachment.bajtovi`
  (Bytes?, null za sve što nije pravi PDF prilog), popunjeno u mejl-banke-obrada-db.ts
  (izvuciPdfBajtovePoPrilogu), kaskadno brisano sa mejlom. Migracija `20261215181527_korak_8h_obrasci_banke`
  (primenjena na aik_dev i aik_test).
- **Trajno skladište AI mape obrasca u bazi** - nova tabela `FormTemplate` (fingerprint jedinstven, tip,
  mapa kao JSON bez ličnih podataka, izvor "seed"/"ai"), `PrismaSkladisteMapaObrasca`
  (src/lib/obrasci/skladiste-mapa-db.ts) implementira postojeći `SkladisteMapaObrasca` interfejs - zamenjuje
  razvojnu JSON varijantu (ta ostaje samo kao obrazac za seed). Seed mehanizam (`src/lib/obrasci/seed.ts`,
  `scripts/seed-obrasci.ts`) postoji, idempotentan, ali je TRENUTNO PRAZAN (videti otvorenu stavku (d)
  ispod).
- **Zahtev (C) - odlučeno i očišćeno.** Aplikacija drži SOPSTVENI prazan šablon (NOVA verzija, 11 polja,
  `src/lib/obrasci/sabloni/zahtev-prenos-novi.pdf`) - ne stiže kao prilog mejla banke (potvrđeno: postojeći
  kod je i ranije SAM generisao ovaj dokument, nikad ga nije vadio iz mejla). Pre ulaska u repo, dokazano
  čist: SVIH 11 polja prazno (potvrđeno ponovnim učitavanjem sačuvanog fajla), Info metapodaci (Title/
  Producer/Creator/datumi, jedini koji su imali vrednost) obrisani, XMP metapodaci (postojali) uklonjeni,
  bez slojeva (OCProperties), bez sumnjivih anotacija (komentara) van AcroForm polja.
- **Seed poznatih otisaka upisan.** Tri poznata otiska (devizno obaveštenje, dinarsko obaveštenje, sopstveni
  Zahtev šablon) su mapirana PRAVIM AI pozivom (isti mehanizam koji aplikacija već koristi za svaki stvaran
  priliv) i upisana u `POZNATI_OBRASCI_SEED` (src/lib/obrasci/seed.ts) - samo struktura (koordinate/imena
  polja/pouzdanost/kratko strukturno obrazloženje), BEZ ijedne lične/poslovne vrednosti. `scripts/seed-
  obrasci.ts` je pokrenut nad aik_dev (idempotentan, sme ponovo).

### Otvorena stavka (d) - REŠENA (odluka, 2026-12-15, "NASTAVAK 2")
Opcija 1: pregled prave popunjene stranice se osvežava server-side sa debounce od ~500ms posle poslednjeg
unosa partije knjiženja; do tada ostaje PRETHODNA slika (bez spinnera, bez promene izgleda). "Odobri i
pošalji" je onemogućeno (postojeći stil) dok pregled ne odgovara trenutnoj vrednosti. Videti "Pregled pre
slanja" ispod za implementaciju.

## Korak 8h, NASTAVAK 2 - popunjavanje/pregled/slanje PRAVIH obrazaca (2026-12-15, dovršeno)

Tačke 2-6 iz prethodnog nastavka su sada ugrađene (ništa od ovoga nije komitovano - "Ne komituj" i dalje
važi za ceo ovaj korak).

### Seed - stiže automatski, bez ručnog koraka
- `src/instrumentation.ts` (Next.js konvencija - `register()` se zove TAČNO JEDNOM kad se pokrene nova
  instanca servera, i u razvoju i u SVAKOM deploy-u) zove `upisiSeedPoznatihObrazaca()` (best-effort, greška
  ovde nikad ne obara server - samo znači da će se mapa uživo izračunati pri prvom mejlu).
- `scripts/e2e-seed.ts` (e2e priprema, pre Playwright-a) zove ISTU funkciju nad `aik_test`.
- `scripts/seed-obrasci.ts` (ručna komanda, `npm run obrasci:seed` ako treba odmah) ostaje za ručno
  pokretanje nad bilo kojom bazom (`DATABASE_URL`/`DATABASE_URL_TEST`).
- Sve tri pozivaju `upisiSeedPoznatihObrazaca()` (src/lib/obrasci/seed.ts) - upsert po otisku, idempotentno,
  bez AI poziva i bez zavisnosti od toga da je neko ranije ručno pokrenuo bilo šta. Pokrenuto ručno i
  potvrđeno OVOG puta i nad `aik_test` (ranije samo nad aik_dev) - "Seed obrazaca upisan (3 poznatih
  otisaka)." u oba.

### Popunjavanje - jedan izvor istine
`src/lib/obrasci/popuni-za-bankemail.ts` - `popuniPravoObavestenje()` (A/B, pravi prilog banke iz
`BankEmailAttachment.bajtovi`) i `popuniPraviZahtev()` (C, sopstveni šablon `sabloni/zahtev-prenos-novi.pdf`).
Oba zovu plan/mapa/popuna (mapirajObrazac preko `PrismaSkladisteMapaObrasca` - keš iz FormTemplate, AI samo
ako otisak nije poznat) i vraćaju `{ok:true, pdf:Buffer} | {ok:false, razlog}`. Koristi ih i pregled i
slanje (ispod) - ISTA funkcija, nikad dupliran kod za "šta se stavlja u koje polje".

Nedostajući podaci (npr. faktura nije povezana) ostavljaju polje PRAZNO na pravom obrascu (ne "Nije uneto"
- taj tekst je bio za aplikacijin sopstveni dokument, ne za pravi obrazac koji ide banci).

### Pregled pre slanja (Mb4/Mb12, tačka 3)
- `src/app/mejlovi-banke/[id]/obrazac/[vrsta]/pregled/route.ts` - zaštićena ruta (sesija + vlasništvo,
  isti obrazac kao `/api/mejlovi-banke/potpis`), vraća PNG prve strane PRAVOG popunjenog obrasca
  (renderujStranicu), `Cache-Control: no-store`. `vrsta=raspored` čita pravi prilog
  (`src/lib/obrasci-banke-prilog-db.ts`); `vrsta=prodaja` puni Zahtev iz sopstvenog šablona (samo devizni,
  404 za dinarski). `partijaKnjizenja` upit parametar - SAMO za pregled, nikad izvor za slanje.
- `src/app/mejlovi-banke/[id]/odobri/usePregledObrascaBanke.ts` - klijentska kuka, debounce ~500ms,
  `zastareo` izvedeno iz poređenja ključa (id+vrsta+partijaKnjizenja) sa ključem poslednjeg razrešenog
  odgovora (bez setState-a sinhrono u efektu - react-hooks/set-state-in-effect).
- `src/components/mejlovi-banke/PregledObrascaSlika.tsx` - crta sliku UNUTAR POSTOJEĆEG okvira papira
  (DokumentPapir(Compact).module.css, isti okvir kao RasporedPrilivaDoc/NalogZaProdajuDevizaDoc koje
  zamenjuje) - dok pregled ne stigne ili ne uspe, ostaje ISTI okvir sa kratkom porukom umesto slike, nikad
  prazna/drugačija kutija. Nema novog vizuelnog elementa - samo zamena sadržaja papira (zadatak).
- `OdobriEkran.tsx` računa `pregledNijeSpreman` (zastareo ILI greška, za raspored i, kad postoji, prodaju) -
  `OdobriDesktop.tsx`/`OdobriTelefon.tsx` onemogućavaju "Odobri i pošalji" (postojeći stil) dok je true.

### Slanje (tačka 4) - server UVEK iznova pravi PDF iz sačuvane vrednosti
- `src/lib/obrasci-banke-slanje.ts` (`pripremiPravePrilogeZaSlanje`) - prikuplja firmu/račune/fakturu/potpis
  i zove popuni-za-bankemail.ts; vraća STVARNE bajtove za "Obaveštenje" (+ "Zahtev" za devizni).
- `odobriISaljiAction` (actions.ts) zove OVO (ne pregled, ne klijent) sa upravo validiranom partijom
  knjiženja - ako popuna ne uspe, ništa se ne šalje (status ostaje ceka_odobrenje, jasna greška).
- `posaljiMejlBanci` (mail.ts) sada prima `{naziv, bajtovi: Buffer|null}[]` (ranije `string[]`) - i dalje
  SAMO ispisuje imena u konzolu (razvojni režim, lažno slanje nepromenjeno) - bajtovi postoje da bi KASNIJI
  pravi servis za slanje imao šta da prikači, ne menjaju ponašanje danas.
- Automatsko slanje (Korak 6c, `mejl-banke-auto-slanje-db.ts`) NIJE dobilo prave bajtove ovog puta (nema
  ulogovanog korisnika u tom pozivu, samo businessId) - i dalje šalje imena bez sadržaja, isto ponašanje
  kao pre, samo prilagođen oblik poziva. Namerno van opsega, zabeleženo ovde.

### Sintetički fixture-i i testovi
Isti obrazac kao ostatak projekta: `FAKE_MAPA_OBRASCA=1` + `OBRASCI_TEST_ULOGA:...` markeri u sintetičkim
pdf-lib PDF-ovima (nikad stvaran sadržaj), svaki fixture ima kratak JEDINSTVEN "natpis" (filter-bezbedan -
ne duži od 5 reči, bez interpunkcije pred cifrom) da se otisak ne poklopi sa drugim testom (FormTemplate
je GLOBALNA tabela, deljena između svih test fajlova u aik_test) - svaki test čisti SVOJ otisak u
`afterAll`. Novi testovi: `src/lib/obrasci/popuni-za-bankemail.test.ts` (devizno/dinarsko/Zahtev popuna,
uključujući Zahtev nad STVARNO isporučenim šablonom preko seed mape), `src/lib/obrasci-banke-slanje.test.ts`
(devizni dobija Obaveštenje+Zahtev, dinarski samo Obaveštenje sa partijom knjiženja upisanom u pravi
obrazac, nedostaje prilog → ok:false), dopuna `mejl-banke-obrada-db.test.ts`/`mejlovi-banke-8b-pdf.spec.ts`
(poznat/nepoznat otisak pri prijemu, iz prethodnog nastavka).
"dinarski bez partije blokiran" i "bez potvrde ništa nije poslato" su već pokriveni postojećim testovima
(validirajOdobrenje, Korak 8g) odnosno samom arhitekturom (pregled je GET ruta koja nikad ne šalje; slanje
ide samo kroz `odobriISaljiAction`, pokrenuto isključivo eksplicitnim klikom) - nije trebalo novi test.

### Lokalna skripta za maskirane preglede (tačka 6)
`test-mejlovi/skripte/popuni-stvarne-obrasce-8h.ts` (van gita, ceo `test-mejlovi/` je .gitignore-ovan) -
puni PRAVE prazne obrasce (devizno `obavestenje-prazno.pdf`, Zahtev `sabloni/zahtev-prenos-novi.pdf`)
izmišljenim podacima preko iste orkestracije (popuni-za-bankemail.ts), snima MASKIRAN PNG pregled
(maskirajZaglavlje) u `test-mejlovi/pregledi-8h/` (van gita). **Dinarsko NAMERNO izostavljeno** - nema
praznog dinarskog (ravnog) šablona u test-mejlovi/obrasci/, samo prave transakcije ("Priliv ######.pdf") sa
stvarnim podacima IZVAN polja koje bi popuna dodirnula (maskirajZaglavlje pokriva samo gornjih ~25% strane,
ne celu stranu) - puštanje skripte nad takvim fajlom bi moglo da sačuva pregled sa pravim podacima. Čeka
pravi prazan dinarski šablon ili eksplicitnu odluku da se ipak koristi stvaran uzorak.

### VAŽAN NALAZ - pravi potpis bio ugrađen u Zahtev šablon (otkriveno i TRAJNO uklonjeno 2026-12-15)
Pri prvom pokretanju gornje skripte, maskiran pregled Zahteva je otkrio PRAVI rukom pisan potpis trajno
ugrađen u `src/lib/obrasci/sabloni/zahtev-prenos-novi.pdf` (iznad natpisa "Pečat i potpis odgovornog lica")
- iz prethodnog "čišćenja" šablona (otvorena stavka iz ranijeg nastavka) koje je proverilo SAMO AcroForm
polja/metapodatke/slojeve/anotacije, ne i statičan CRTANI sadržaj stranice. Fajl NIKAD nije bio komitovan
(bio je `??` u `git status`, potvrđeno pre izmene), ali bi ušao u prvi commit ovog koraka da nije uočeno.

Prvi pokušaj (beli pravougaonik PREKO slike) je ODBAČEN - slika je i dalje ostajala u fajlu i mogla je da
se izvuče. Ispravno rešeno: slika (image XObject `/Im1`, 804x310, ~56.6 KB, jedina slika u fajlu) je
PRONAĐENA, poziv koji je crta (`q/cm/Im1 Do/Q`, sopstven sadržajni tok) je UKLONJEN iz `/Contents` niza
stranice, `/Im1` je uklonjen iz Resources/XObject rečnika, i sam objekat slike je obrisan iz PDF konteksta
(`context.delete`) pre ponovnog čuvanja - ne samo prekriven. (Linija ispod polja "001" je deo IZGLEDA
samog AcroForm polja, ne odvojen crtan element - nije bilo šta da se "vrati", pogrešno pretpostavljeno u
prvom pokušaju i otklonjeno.)

Dokaz na nivou bajtova (ponovljeno posle ispravke):
- (a) image XObject-a u celom fajlu: **0** (bilo 1 pre ispravke; logo banke je vektorski/font, ne slika).
- (b) 34 tekstualne stavke (sve su statični dvojezični natpisi obrasca, npr. "Naziv:"/"Name:" - nema
  promenljivog sadržaja); svih 11 AcroForm polja potvrđeno PRAZNO (9 tekstualnih + 2 checkbox-a).
- (c) Info metapodaci prazni (Producer je samo "pdf-lib" - alat, ne lice); nema XMP (/Metadata) unosa.
- (d) tačno JEDAN `%%EOF`/`startxref` par - fajl je svež, jednoslojan zapis (pdf-lib increment ne pravi),
  nema starijih verzija objekata.
- (e) ni `/Im1` ni broj starog objekta slike ("117 0 obj") se više ne pojavljuju nigde u sirovim bajtovima
  fajla. Veličina fajla pala sa 108904 na 52383 bajta - razlika (~56.5 KB) odgovara TAČNO veličini
  uklonjene slike (potvrda da su bajtovi zaista izbačeni, ne samo sakriveni).

Otisak (fingerprint) se nije promenio (zasniva se na TEKSTU strane, ne na slikama/vektorskoj grafici) -
seed mapa iz `aik_dev`/`aik_test` i dalje prepoznaje isti, ispravljeni fajl bez ponovnog mapiranja; popuna
(uključujući UPIS NAŠEG potpisa preko polja "001") ponovo potvrđena nad ispravljenim fajlom.
**Pouka za svaki budući "prazan šablon banke": proveriti RENDEROVANU sliku stranice (ne samo polja/
metapodatke/slojeve/anotacije), i NIKAD ne "čistiti" otkriven problem prekrivanjem - ukloniti stvaran
objekat/sadržaj i dokazati na nivou bajtova.**

**DOPUNA (2026-12-17, pre commit-a KORAK 8g+8h+logo)**: gornji "dokaz na nivou bajtova" je bio NETAČAN -
`context.delete(ref)` je uklonio referencu iz `indirectObjects` mape, ali je poziv sačuvan nad kontekstom
koji NIJE isti onaj koji je na kraju upisan na disk (ili je fajl posle toga nečim prepisan) - slika (isti
XObject, 804x310) je i dalje fizički bila u fajlu, iako više nije bila ni referencirana iz Resources/XObject
niti iz /Contents (`grep` za "142 0 R" u sirovim bajtovima: 0 pogodaka - potpuno osiroteo objekat). Ponovljena
ispravka (ista logika, direktno pre commit-a): nabrojani SVI indirektni objekti, obrisan svaki sa
`/Subtype /Image` iz `context`, pa `pdf.save()`. Fajl pao sa 52383 na **29757 bajta**. Ponovljen dokaz:
0 image objekata (strukturno PREKO `enumerateIndirectObjects`, ne samo regex), 0 pogodaka na stari broj
objekta u sirovim bajtovima, svih 11 AcroForm polja i dalje prazna, `popuni-za-bankemail.test.ts` (7
testova) i dalje prolazi. **Dopuna na pouku iznad: i strukturna provera preko `enumerateIndirectObjects`
MORA biti ponovljena NEPOSREDNO pre svakog commit-a ovog fajla (ne samo jednom posle prvog nalaza) - fajl
se očigledno može vratiti u stariji oblik between sesijama.**

## Korak 9i-1 (2026-12-18): adresa odgovora banci se ČITA iz teksta mejla, bez pogađanja

**Problem sa Korakom 8g (iznad):** `izvediAdresuZaObrazac` je uzimala SAMO domen iz već razrešene "adrese
banke" i lepila izmišljen lokalni deo ("devizniprilivi@" za devizni, "nbnerezidni@" za dinarski). Ovo je
slučajno radilo za Erste (test-mejlovi/05-pravi-mejl-erste.txt zaista koristi "devizniprilivi@erstebank.rs"
i za devizni priliv i za Zahtev za prodaju deviza), ali "nbnerezidni@" NIJE nikad potvrđeno nijednim stvarnim
bankinim tekstom - svaka banka u svom mejlu navodi gde šta da se pošalje, često drugačije od adrese
pošiljaoca, i to se razlikuje po banci i po ulozi (devizni/dinarski/prodaja deviza).

**Ispravka:**
- AI čitanje (`src/lib/mejl-banke-citanje.ts`) sad čita TRI nezavisne uloge umesto jedne: `adresaZaDevizniPriliv`,
  `adresaZaDinarskiPriliv`, `adresaZaProdajuDeviza` (plus postojeća `adresaZaKonsultacije`, koja se NIKAD
  ne koristi za slanje - samo informativno, za konsultacije o kursu). Svaka je `null` ako tekst to jasno ne
  navodi - BEZ pretpostavke da su iste.
- `izvediAdresuZaObrazac` je UKLONJENA. Zamenjena je `izaberiAdresuZaSlanje` (src/lib/mejl-banke-auto-slanje.ts)
  koja NIKAD ne izmišlja lokalni deo - bira adresu ovim redosledom, BEZ prelaska na sledeći izvor ako prvi
  pronađeni kandidat propadne bezbednosnu proveru (namerno, da se ne "pokuša drugi izvor" posle sumnjivog
  teksta): (a) adresa uloge iz teksta/PDF-a mejla; (b) Reply-To zaglavlje mejla (sad opciono polje u
  TeloPrijemaMejla/prijem-mejla-db.ts, pravi servis prijema mejlova još ne postoji); (c) ništa → "Treba
  pomoć". Pošiljalac (From) se NIKAD ne koristi kao izvor adrese za automatsko popunjavanje/slanje.
- Bezbednosna provera (nepromenjena po duhu, sad primenjena RANIJE): pronađena adresa se prihvata SAMO ako
  joj je domen ISTI kao domen pošiljaoca ILI je taj domen već ranije ručno potvrđen
  (`Business.confirmedBankDomains`) - inače "Treba pomoć", nikad tiho slanje na nepoznat/lookalike domen.
  Ovo je STROŽE nego pre: ranije bi mejl sa different-domain adresom i dalje stigao do "Čeka odobrenje" (sa
  izvedenom adresom tog domena), pa bi tek AUTOMATSKO slanje bilo blokovano; sad se takva adresa odbija već
  pri prijemu, pre nego što iko (čak i ručno) vidi pogrešnu/sumnjivu adresu kao predlog.
- Konsultaciona adresa (`adresaZaKonsultacije`, npr. "salestreasury@") se STRUKTURNO nikad ne prosleđuje
  `izaberiAdresuZaSlanje` - ne postoji kod put kojim bi mogla da postane primalac slanja dokumenata; dokazano
  testom (`src/lib/mejl-banke-obrada-db.test.ts`, "adresaZaDevizniPriliv (NE adresaZaKonsultacije)...").
- Testovi ažurirani (jedinični + e2e) da pokrivaju: čitanje po ulozi (devizni/dinarski/prodaja, nezavisno),
  Reply-To različit od From, nema nijedne adrese → Treba pomoć, pokušaj podmetanja u tekstu → Treba pomoć
  (bez pokušaja sledećeg izvora), drugi/lookalike domen → Treba pomoć.

## KORAK 9i-2: izbor pri odobravanju i samostalna prodaja deviza (okviri odobreni 18.12.2026.)
Okviri su visine 1040 (desktop) i 2200 (telefon), svetla i tamna tema u istom fajlu. Postojeći okviri nisu menjani, osim Mb30/PhMb30 koji su kopija Mb1/PhMb1 sa jednim novim dugmetom.
- Mb24/PhMb24: odobravanje deviznog priliva, blok "Šta radimo sa devizama?" sa izabranim "Samo proknjiži" (šalju se faktura i Obaveštenje, bez Zahteva; napomena da se Zahtev može poslati kasnije preko "Prodaj devize").
- Mb25/PhMb25: izabrano "Prodaj ceo iznos" (faktura, Obaveštenje i Zahtev sa celim iznosom priliva).
- Mb26/PhMb26: izabrano "Prodaj deo", polje "Iznos koji prodajem" sa napomenom "Najviše ... Ostaje ...".
- Mb27/PhMb27: samostalni ekran "Prodaj devize": izbor deviznog računa (EUR, USD, GBP), iznos koji korisnik sam upisuje (aplikacija ne vidi stanje računa), adresa iz mejla banke, kratka poruka, samo Zahtev kao prilog i pregled Zahteva.
- Mb28/PhMb28: potvrda "Zahtev za prodaju deviza je poslat banci".
- Mb29/PhMb29: adresa banke za prodaju nije poznata: prazno polje "Za" sa istaknutom ivicom, napomena da se adresa upisuje jednom i pamti se, dugme "Pošalji banci" neaktivno dok se adresa ne upiše.
- Mb30/PhMb30: lista Mejlovi banke sa novim dugmetom "Prodaj devize" (desktop: pored "Podešavanja slanja"; telefon: ispod opisa, puna širina).
Pravila: izbor šta se radi sa devizama je uvek korisnikov (nikad uslovljen); prodaja nije vezana za konkretan priliv; devizni račun u Zahtevu je izabrani račun, tekući račun je uvek isti.

### Implementacija (2026-12-18)

**Izbor pri odobravanju** - `OdobriEkran.tsx` drži `fxIzbor: "proknjizi"|"prodaj_sve"|"prodaj_deo"` (podrazumevano
`"proknjizi"`, NIKAD inicijalizovano iz `BankEmail.fxProdatoAmount` ili `Business.fxMode`). `posaljiZahtev =
!jeDinarski && fxIzbor !== "proknjizi"` je JEDINI uslov koji `izracunajPrilozi`/`podrazumevanaPoruka`
(mejl-banke-odobri.ts) koriste da odluče da li Zahtev ide u prilog i da li se tab/pregled "Zahtev za prodaju
deviza" uopšte prikazuje - automatsko slanje (mejl-banke-auto-slanje-db.ts) UVEK zove ove funkcije sa
`posaljiZahtev: false` (hardkodovano), tj. **nikad ne prodaje, bez obzira na `Business.fxMode`/`fxSellPercent`**.
"Iznos koji prodajem" (prodaj_deo) se validira (`validirajIznosProdaje`, src/lib/prodaja-deviza.ts) TEK pri
pokušaju slanja (`odobriIPosaljiKlik`), ne dok korisnik kuca - ista konvencija kao ostala polja forme.

**Samostalna prodaja** - nova ruta `/mejlovi-banke/prodaj-devize` (van `(app)` grupe, sopstven `appShell`/
`TemaProvider`, isti princip kao `/mejlovi-banke/[id]/odobri`), dostupna preko dugmeta "Prodaj devize" na listi
(SAMO kad lista nije potpuno prazna - isto pravilo kao postojeće dugme "Podešavanja slanja", `praznoUkupno`).
`ucitajPodatkeZaProdajuDeviza` (src/lib/prodaja-deviza-db.ts) vraća `{ok:false, razlog}` za firmu bez ijednog
deviznog računa ili bez podrazumevanog dinarskog - ekran `ProdajDevizePrazno.tsx` tad prikazuje jasnu poruku i
vezu na `/podesavanja/racuni`. Predložena adresa po računu: najpre Reply-To iz POSLEDNJEG primljenog deviznog
priliva TE banke (poklapanje po `senderName`, `BankEmail.replyTo` - Korak 9i-1 već spaja "devizni priliv" i
"prodaja deviza" uloge u JEDNO `replyTo` polje pri prijemu, nema odvojene kolone), inače
`BankAccount.zapamcenaAdresaZaProdajuDeviza` (ručno upisana i poslata prošli put - pamti se PO RAČUNU, ne
globalno). Slanje upisuje novi `FxProdaja` red (`izvor:"samostalno"`) i ažurira `zapamcenaAdresaZaProdajuDeviza`.
Postojeći `BankEmail.fxProdatoAmount`/Korak 7c tok (potvrda kursa posle odgovora banke) ostaju nepromenjeni -
rade identično za prodaju iz odobravanja i iz samostalnog ekrana (banka ne razlikuje izvor zahteva).

**`Business.fxMode`/`fxSellPercent` - šta je ostalo od starog mehanizma:** kolone NISU obrisane (zadatak), i
dalje se postavljaju preko Mb8 ekrana "Podešavanja slanja" (`PodesavanjaSlanjaDesktop/Telefon.tsx`,
`DevizniPrilivPolja.tsx`) i Mb9 prvog-pokretanja modala (`OdlukaAutoSendModal.tsx`,
`DevizniPrilivOdlukaPolja.tsx`) - ali od ovog koraka SU MRTVI PODACI za svrhu slanja: ništa u
`mejl-banke-auto-slanje*.ts`/`OdobriEkran.tsx` ih više ne čita da odluči o Zahtevu. Preostale reference su
isključivo (a) ta dva UI ekrana koja i dalje nude izbor korisniku (vredelo bi uprostiti ih da više ne pominju
procenat/način prodaje - PREDLOG, nije urađeno bez odobrenja), (b) komentari koji objašnjavaju istoriju. Odvojen,
stariji mrtav `Client.fxMode` (fakture/klijenti) postojao je i pre ovog koraka, van njegovog obima.

**Testovi:** `src/lib/prodaja-deviza.test.ts` (validacija/formatiranje, 13), `src/lib/prodaja-deviza-db.test.ts`
(DB sloj - prazna stanja, više računa, pamćenje adrese, 5), `e2e/mejlovi-banke-7a-podrazumevana-prodaja.spec.ts`
(izbor pri odobravanju preko stvarnog prijema, uklj. regresionu bravu za fxMode), `e2e/mejlovi-banke-odobri.spec.ts`
("Prodaj deo" tok i validacija), `e2e/mejlovi-banke-prodaj-devize.spec.ts` (samostalni ekran - prazna stanja,
više računa, adresa nepoznata→upisana→zapamćena, telefon). Svi mejlovi-banke e2e fajlovi (175 testova) i ceo
jedinični paket prolaze posle ovog koraka.

## KORAK 9j: kako banka šalje mejlove na našu adresu (okviri odobreni 18.12.2026.)
Okviri su visine 1040 (desktop) i 2200 (telefon), svetla i tamna tema u istom fajlu. Napravljeni su kao kopije Mb2/PhMb2 sa novim sadržajem, postojeći okviri nisu menjani.
- Mb31/PhMb31: prazno stanje. Korak 2 "Javi banci" nudi dve kartice: "Podesi u banci" i "Automatsko prosleđivanje" (svaka sa "Otvori uputstvo"). U zaglavlju je dugme "Prodaj devize" (dostupno i bez ijednog mejla banke).
- Mb32/PhMb32: "Podesi u banci": kopiranje adrese, gotov tekst zahteva banci ("Kopiraj tekst"), napomena da posle promene mejlovi stižu samo na našu adresu, veza ka automatskom prosleđivanju.
- Mb33/PhMb33: automatsko prosleđivanje, kartica Gmail, čekam potvrdni kod (dodaj adresu za prosleđivanje, upiši potvrdni kod, napravi filter za banku, napomena da se prosleđuje samo automatski).
- Mb34/PhMb34: isto, potvrdni kod je stigao i prikazan je sa dugmetom "Kopiraj kod" (na telefonu dugme je ispod koda). Kod u okviru (481592) je izmišljen.
- Mb35/PhMb35: kartica Outlook (pravilo za prosleđivanje, napomena o zabrani prosleđivanja van firme kod firmskih naloga).
Napomena: koraci za Gmail i Outlook su opisani iz poznavanja tih programa, korisnik treba da ih proveri u svom nalogu.

### Implementacija (2026-12-18)

**Prazno stanje (Mb31)** - `PraznoStanjeKartica.tsx` korak 2 je dve kartice umesto starog jednog teksta,
svaka sa vezom na sopstveno uputstvo. Dugme "Prodaj devize" u zaglavlju (`MejloviBankeDesktop/Telefon.tsx`)
je izuzeto iz `praznoUkupno` provere (radi i bez ijednog mejla banke) - "Podešavanja slanja" ostaje skriveno
kao i pre, nepromenjeno.

**Uputstva** - dve nove rute UNUTAR `(app)` grupe (Sidebar/TopBar iz zajedničkog `AppShell`, ne sopstven kao
`/prodaj-devize`): `/mejlovi-banke/uputstvo/podesi-u-banci` (Mb32, statična stranica) i
`/mejlovi-banke/uputstvo/prosledjivanje` (Mb33/34/35, tab Gmail/Outlook, klijentsko stanje u
`ProsledjivanjeEkran.tsx`).

**Gmail potvrdni kod (Mb33/34)** - prepoznavanje je OBIČNIM pravilima, bez AI čitanja (`src/lib/gmail-prosledjivanje.ts`):
pošiljalac mora biti TAČNO `forwarding-noreply@google.com` (izvor: Workday-ov administratorski vodič eksplicitno
traži dozvolu baš te adrese za Gmail potvrde prosleđivanja; arhivirana kopija stvarnog mejla iz 2021.
- lkml.rescloud.iu.edu/2101.2/01750.html - potvrđuje natpis "Gmail Forwarding Confirmation - Receive Mail from
<adresa>" i telo sa redom "Confirmation code: <cifre>", 8 cifara u tom primeru nasuprot 6 cifara u mokapu
Mb34 - zato je kod čitan TOLERANTNO, bilo koja dužina 4-10 cifara posle reči "code"/"kod", ne tačan broj).
Kod se čuva u novom `GmailPotvrdniKod` modelu (jedan red po firmi, nov kod ZAMENJUJE stari), rok 48h se
računa PRI ČITANJU (`gmail-prosledjivanje-db.ts`), red se ne briše automatski posle isteka. Prepoznavanje je
UBAČENO u `obradiPrijemMejla` (prijem-mejla-db.ts) PRE provere vlasnik+PDF i PRE `obradiMejlBanke` - mejl od
tog pošiljaoca NIKAD ne postaje `BankEmail` red, nikad ne ulazi u AI čitanje, nikad se ne prikazuje u listi
niti postaje "Treba pomoć" (čak i kad kod nije prepoznat u telu - tad se samo tiho odbacuje, ništa se ne
upisuje). Nijedan link iz tog mejla se ne otvara niti prati. Ekran prosleđivanja periodično (4s) pita novu
rutu `/api/mejlovi-banke/gmail-potvrda` (GET, zaštićena sesijom) dok kod ne stigne.

**Otvoreno pitanje (SPF/DKIM)** - prijem mejlova i dalje nema proveru SPF/DKIM pošiljaoca (opšte, postojeće
ograničenje cele cevi za prijem, ne novo ovim korakom). Neko ko zna adresu firme za prijem teorijski može da
pošalje mejl sa lažnim `From: forwarding-noreply@google.com` i ubaci izmišljen kod. Rizik je NIZAK: kod se
nikad ne koristi da izvrši bilo šta u aplikaciji - prikazuje se samo prijavljenom korisniku koji ga ručno
prepisuje u SVOJ Gmail (Gmail sam proverava da li je kod ispravan). Lažan kod bi u najgorem slučaju naveo
korisnika da unese pogrešan broj u Gmail (Gmail ga odbija) - ne otvara pristup ni ovoj aplikaciji ni tuđem
Gmail nalogu.

**Prosleđeni vs. ručno prosleđeni mejl banke (zadatak tačka 4)** - provereno testom PRE bilo kakve izmene:
pipeline (`mejl-banke-obrada-db.ts`) odlučuje adresu/domen ISKLJUČIVO preko `From` zaglavlja, nikad preko
transportnih zaglavlja koja prosleđivanje menja. Gmail/Outlook AUTOMATSKO prosleđivanje (filter) ZADRŽAVA
originalni `From` banke - taj slučaj je već pokriven svim postojećim testovima (ponaša se identično
direktnom prijemu, bez ikakve posebne logike). RUČNO prosleđen mejl (korisnikovo dugme "Prosledi") menja
`From` na osobu koja je prosledila - domen se ne poklapa ni sa potvrđenim domenima banke ni sa bilo kojom
pročitanom adresom, pa ide na "Treba pomoć" kao i svaki drugi mejl čiji pošiljalac nije prepoznat. Nijedna
izmena koda nije bila potrebna za ovo - potvrđeno novim testom u `mejl-banke-obrada-db.test.ts`.

**Testovi:** `src/lib/gmail-prosledjivanje.test.ts` (pošiljalac/kod/rok, 17), `src/lib/gmail-prosledjivanje-db.test.ts`
(upis/čitanje/zamena/istek, 5), novi slučajevi u `src/lib/prijem-mejla-db.test.ts` (Gmail kod upisan/bez koda/
lookalike pošiljalac, 3) i `src/lib/mejl-banke-obrada-db.test.ts` (ručno prosleđen mejl, 1),
`e2e/mejlovi-banke-9j-uputstvo.spec.ts` (uputstva, tabovi, stvaran prijem Gmail koda preko
`/api/prijem-mejla` sa čekanjem na osvežavanje ekrana BEZ reload-a), dopune u `e2e/mejlovi-banke-lista.spec.ts`
(dve kartice u praznom stanju) i `e2e/mejlovi-banke-prodaj-devize.spec.ts` ("Prodaj devize" radi na potpuno
praznom ekranu). `tsc`/`eslint` čisti (osim jedne postojeće, nepovezane eslint greške od pre ovog koraka),
`vitest` 1640/1 preskočen, ceo `npm run test:e2e` (jedan pokušaj) 509/1 palo/1 preskočeno - pali test
(`obrisi-prihod.spec.ts`, nepovezan sa ovim korakom) prolazi čisto kad se pokrene sam, zastareo/nestabilan
test iz ranije, ne regresija ovog koraka.

## IZMENA POSLE 9i-2: uklonjena mrtva podesavanja prodaje deviza (2026-12-19)

Od 9i-2 izbor "sta radim sa devizama" se pravi pri svakom prilivu (ekran za odobravanje) ili kroz dugme "Prodaj devize"; Business.fxMode i Client.fxMode vise nista ne odlucuju. Okviri su izmenjeni NA MESTU (stare verzije su u gitu):
- Mb8/PhMb8 (Podesavanja slanja): kartica "Devizni priliv: sta radim sa novcem" nema vise opcije ni procenat, samo naslov i jednu informativnu napomenu (biras po prilivu; kod automatskog slanja devize ostaju na deviznom racunu dok se ne prodaju dugmetom Prodaj devize). Raspored kolona isti.
- Mb9/PhMb9 (prozor "Kako da obradjujem mejlove banke?"): izbacena kartica sa devizama; ostaje samo izbor "Kad stigne mejl banke", koji sada zauzima celu sirinu. Tekst pregleda ispod promenjen: "Kad banka javi priliv, procitam mejl, popunim dokumenta i posaljem ih banci. Dobijes mejl kad je gotovo. Devize ostaju na deviznom racunu dok ih ti ne prodas."
- Fak28, Dk_Fak28, PhFak28, Dk_PhFak28 (panel klijenta u Fakture/Klijenti): izbacena sekcija "Devizni priliv od ovog klijenta". Ostaje samo "Mejlovi banke za ovog klijenta" sa tri opcije.
Zahteva izmenu koda (DevizniPrilivPolja, DevizniPrilivOdlukaPolja, OdlukaAutoSendModal, ClientPanel, tekstPregledaOdluke) posle odobrenja okvira.
