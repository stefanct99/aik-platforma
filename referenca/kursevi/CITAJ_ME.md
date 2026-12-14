# Kursevi NBS (Korak 9h) - tehnicka referenca

Servis (src/lib/kursevi/) daje zvanican srednji kurs NBS za dati dan/valutu, da se Income.rate i
Income.amountRsd upisu SAMI (kod odobravanja priliva u mejlovima banke) umesto da zavise iskljucivo od
rucnog unosa/"Ispravi". Ovaj fajl je tehnicka referenca za servis sam, ne paket dizajn-frejmova (ovaj
korak NE dodaje nijedan novi vizuelni element ni tekst u UI).

## Izvor i redosled

1. **Kes** (tabela `exchange_rate`, globalna - nije vezana za firmu). Jedinstven kljuc `(rateDate, currency)`.
2. **NBS javni izvoz** (bez naloga): `GET .../ExchangeRate/IndexByDate?...&Date=DD.MM.YYYY.&ExchangeRateListTypeID=3`
   vraca stranicu sa `ExchangeRateListID` (GUID), pa `GET .../ExchangeRate/Download?ExchangeRateListID=<guid>&Format=xml`
   vraca XML sa SVIM valutama za taj dan.
3. **Agregator** `kurs.resenje.org/api/v1/rates/{datum}` - SAMO rezerva, koristi se jedino ako NBS padne.
   Brojevi iz agregatora NIKAD se ne porede sa NBS - ako bi NBS uspeo, agregator se i ne pita.
4. Ako ni jedan izvor ne da vrednost za traženu valutu: `null`. Pozivalac ovo UVEK tretira kao "bez kursa
   za sada", nikad kao grešku korisniku (Income se upiše bez rate/amountRsd, kao i pre ovog koraka).

Zvanican SOAP servis NBS (`ExchangeRateXmlService.asmx`/`ExchangeRateService.asmx`) NIJE korišćen -
zahteva `AuthenticationHeader` (UserName/Password/LicenceID) za SVAKI poziv, nema anonimnog pristupa
(potvrđeno u istrazivanju pre ovog koraka, bez pokušaja registracije/zaobilaženja).

## Keš

Jedan uspešan poziv izvoru upisuje SVE valute iz te liste odjednom, pod `rateDate` = TRAŽENI dan (ne dan
na koji se lista odnosi - videti "Neradni dani" ispod). `listNumber`/`listDate` se čuvaju PO VALUTI, ne
jedan zajednički za ceo odgovor - agregator ume da ima stariju listu za pojedine, ređe menjane valute
(npr. BGN) dok je za većinu ostalih tekuća.

RSD se nikad ne kešira ni ne traži ni od jednog izvora - `getSrednjiKurs("RSD", ...)` uvek vraća `{ rate:
1, source: "rsd" }` odmah.

## Neradni dani

NBS i agregator sami vraćaju POSLEDNJU objavljenu listu kad se traži vikend/praznik (HTTP 200, bez
greške) - servis ovo ne mora posebno da otkriva, samo verno upisuje ono što izvor vrati:
`rateDate` ostaje traženi (neradni) dan, `listDate`/`listNumber` postaju dan/broj STVARNE liste (npr.
petak za subotu/nedelju).

## Jedinica različita od 1

Oba izvora navode jedinicu PO VALUTI u svom odgovoru (NBS: `<Unit>`, agregator: `parity`) - servis je
samo čita i deli (`rate = objavljeni_kurs / jedinica`), nema potrebe za ugrađenom tabelom valuta. Od
valuta koje NBS trenutno navodi, jedinica različita od 1 (uvek 100) zabeležena je za: **BEF, ESP, GRD,
HUF, ITL, JPY, LUF, PTE, SIT** - od ovih, samo **HUF** i **JPY** su danas valute u opticaju (ostalo su
pretklirinške/istorijske valute koje NBS i dalje navodi).

## Budući datum

Datum se poredi po kalendarskom danu u **Europe/Belgrade** zoni (ne UTC - blizu ponoći UTC je već sutra
u Beogradu zimi/leti), ne po golom UTC danu (`src/lib/kursevi/datumi.ts`, `beogradskiDan`/`jeUBuducnosti`).
Datum posle "danas" (Beograd) se NIKAD ne kešira niti traži ni od jednog izvora - odmah `null`.

## Šta ako padne

Svaki izvor ima sopstveni timeout od 8 sekundi (NBS: budžet za OBA njegova poziva zajedno, ne po
pozivu); greška/timeout/neočekivan odgovor izvora se hvata i prelazi se na sledeći izvor, nikad se ne
baca dalje. `getSrednjiKurs` NIKAD ne baca - u najgorem slučaju vraća `null`. Upis kursa pri odobravanju
(bank-emails-odobri-db.ts) se zato nikad ne meša sa greškom za korisnika - Income se upiše bez
rate/amountRsd kao i pre ovog koraka, bez vidljive greške.

`popuniKurseveKojiNedostaju(businessId)` (knjiga-prihoda/page.tsx na otvaranju, i posle odobravanja -
ručnog i automatskog) kasnije pokušava ponovo za prihode sa `rate == null`, najviše 20 po pozivu,
idempotentno; greška po redu se guta, ne prekida ostale. Prihod koji je korisnik ručno ispravio preko
"Ispravi" (`ispraviPrihod`) ima `rate` uvek postavljen, pa ga ova dopuna nikad ne dotiče/pregazi.

## Servis u testovima (e2e)

Mock fajl (`.playwright/.kurs-izvor-mock.json`, JSON mapa valuta->kurs) zamenjuje OBA prava izvora za ceo
život e2e servera (scripts/e2e-server.ts piše fajl PRE spawn-a next dev; src/lib/kursevi/mock.ts ga čita
sveže sa diska pri svakom pozivu - NAMERNO fajl, ne env promenljiva: dugo trajanje punog e2e paketa je u
praksi pokazalo da Next.js dev server ume da izgubi/ponovo primeni environment tokom procesa, dok fajl na
disku ostaje pouzdan koliko god proces dugo trajao). Valuta koje nema u mapi vraća `null` (simulira "izvor
nema podatak za tu valutu", bez potrebe da se mreža stvarno obara). `GBP`/`CHF` su rezervisane isključivo za
`e2e/kursevi-9h.spec.ts` - nijedan drugi e2e fajl ih ne koristi, da EUR/USD ponašanje svih ostalih,
ranije napisanih testova ostane nepromenjeno (ti testovi očekuju da devizni prihod OSTANE bez kursa dok
ga korisnik ručno ne upiše). Fajl se ignoriše kad je `NODE_ENV=production` (brana protiv greške u
produkcionom okruženju, videti `trebaIgnorisatiMock` u mock.ts).
