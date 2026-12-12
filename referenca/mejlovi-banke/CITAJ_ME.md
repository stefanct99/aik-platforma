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
