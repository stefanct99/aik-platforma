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

## Telefon
- PhMb1: lista, PhMb2: prazno stanje, PhMb3: detalj "Ceka tvoje odobrenje"
- PhMb4: "Odobri i posalji banci" (KORAK 4), PhMb12: isto sa prodajom deviza (KORAK 4), PhMb5: potvrda "Dokumenta su poslata banci" (KORAK 4)
- Svi telefonski frejmovi su visine 1950 px (najveca potrebna, PhMb12). PhMb1 do PhMb3 su podignuti sa svojih ranijih visina samo radi ujednacavanja, sadrzaj im je isti.
- PhMb6: detalj "Treba mi tvoja pomoc" (nepoznat posiljalac, KORAK 5), PhMb7: detalj "Zahtev za dodatni dokument" (KORAK 5). Napomena: u PhMb6 se naziv klijenta u izboru skracuje tri tacke, dugmad su pune sirine visine 48 px.
- PhMb8: Podesavanja slanja (KORAK 6), PhMb9: prozor "Kako da obradjujem mejlove banke?" (KORAK 6, na telefonu ceo ekran bez gornje i donje trake i bez spoljne kartice), PhMb10: "Poslato automatski", dinarski priliv, PhMb11: "Poslato automatski", devizni priliv sa prodajom deviza.
- Napomene za PhMb8 do PhMb11: kartice na PhMb8 idu redom stigne mejl, devizni priliv, izuzeci po klijentu, adresa za prijem; adresa za prijem se skracuje tri tacke; u kartici "Poslato banci" naziv je iznad vrednosti (adresa banke je preduga za isti red), a u "Prodaja deviza" naziv i vrednost su u istom redu.
- Napomene za KORAK 4: na telefonu se naslov mejla u polju "Naslov" skracuje tri tacke (ne lomi se), PhMb5 je poravnat uz vrh, a vremenska linija ima "Poslato banci" bez adrese. Vrednosti "Osnov priliva", "Sifra osnova" i racun u papirima su primeri iz frejmova, u aplikaciji vazi "Nije uneto" dok se ne uvede sifrarnik.

## Stavke radjene u KORAKU 1
Mb1, Mb2, Mb3, Mb10, Mb11 (samo prikaz), PhMb1, PhMb2, PhMb3. Sve ostalo ne dirati.
