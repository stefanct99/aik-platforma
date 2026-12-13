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
