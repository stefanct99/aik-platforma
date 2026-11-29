// Prepoznavanje PRAVOG tipa fajla iz sadržaja (Korak 10e-1, zadatak: "proveri i stvarni sadržaj fajla,
// ne samo ekstenziju") - gleda magične bajtove na početku fajla, ignoriše deklarisani MIME tip i
// ekstenziju iz imena (oboje korisnik/pregledač mogu da pogrešno postave ili namerno falsifikuju).
// HEIC NAMERNO izostavljen (zadatak) - prepoznavanje zahteva čitanje ISO BMFF "ftyp" kutije (promenljiva
// dužina, više mogućih "brand" vrednosti: heic/heix/mif1/msf1...), znatno složenije i rizičnije od
// provere fiksnih magičnih bajtova ispod; i dalje bi bio samo prvi korak, jer Claude API (najverovatniji
// izbor za čitanje u Koraku 10e-2) danas ne prima HEIC direktno kao sliku.
export type PrepoznatTipFajla = "pdf" | "jpg" | "png";

export type RezultatTipaFajla = { ok: true; tip: PrepoznatTipFajla } | { ok: false; razlog: string };

const EKSTENZIJA: Record<PrepoznatTipFajla, string> = { pdf: ".pdf", jpg: ".jpg", png: ".png" };
const MIME_TIP: Record<PrepoznatTipFajla, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  png: "image/png",
};

export function ekstenzijaZaTip(tip: PrepoznatTipFajla): string {
  return EKSTENZIJA[tip];
}

export function mimeTipZa(tip: PrepoznatTipFajla): string {
  return MIME_TIP[tip];
}

// Proverava magične bajtove - PDF: "%PDF-", JPEG: FF D8 FF, PNG: 8-bajtni potpis.
export function prepoznajTipFajla(bajtovi: Buffer): RezultatTipaFajla {
  if (bajtovi.length >= 5 && bajtovi.subarray(0, 5).toString("ascii") === "%PDF-") {
    return { ok: true, tip: "pdf" };
  }
  if (bajtovi.length >= 3 && bajtovi[0] === 0xff && bajtovi[1] === 0xd8 && bajtovi[2] === 0xff) {
    return { ok: true, tip: "jpg" };
  }
  const PNG_POTPIS = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (bajtovi.length >= 8 && bajtovi.subarray(0, 8).equals(PNG_POTPIS)) {
    return { ok: true, tip: "png" };
  }
  return { ok: false, razlog: "Fajl mora biti PDF, JPG ili PNG." };
}
