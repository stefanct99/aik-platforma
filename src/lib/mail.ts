// Izolovana funkcija za slanje mejlova (Korak 5): ISTA funkcija za sve mejlove (magic link, potvrda
// e-maila, reset lozinke). TODO: zameniti pravim servisom za transakcione mejlove sa verifikovanim
// domenom (Plan prelaska, odeljak 2). Dok taj servis ne postoji, link se samo ispisuje ovde.
export async function posaljiRazvojniMejl(to: string, naslov: string, url: string): Promise<void> {
  console.log(`\n[RAZVOJNI REŽIM] ${naslov} za ${to}:\n${url}\n`);
}

// Mejlovi banke (Korak "Mejlovi banke 4", "Odobri i pošalji banci") - ISTA razvojna konvencija kao
// posaljiRazvojniMejl iznad (samo ispis u konzolu, NIKAD stvarno slanje), drugačiji oblik parametara jer
// ovde nema jednog "linka" nego naslov/poruku/imena priloga i opcionu kopiju vlasniku.
export async function posaljiMejlBanci(ulaz: {
  to: string;
  cc: string | null;
  naslov: string;
  poruka: string;
  prilozi: string[];
}): Promise<void> {
  const kopija = ulaz.cc ? `\nKopija: ${ulaz.cc}` : "";
  console.log(
    `\n[RAZVOJNI REŽIM] Mejl banci na ${ulaz.to}${kopija}\nNaslov: ${ulaz.naslov}\n\n${ulaz.poruka}\n\nPrilozi: ${ulaz.prilozi.join(", ")}\n`,
  );
}
