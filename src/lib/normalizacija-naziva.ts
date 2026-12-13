// Normalizacija NAZIVA za poređenje pošiljaoca priliva sa Client.name - SAMO razmak/veličina slova
// (trim, mala slova, višestruki razmaci na jedan). NAMERNO se ne skida "d.o.o."/"SRL"/"Inc." i slično iz
// naziva (razmatrano, odbačeno) - skidanje tih sufiksa bi mogло STVORITI lažno poklapanje između DVE
// različite firme sličnog imena (npr. "Acme Inc." i "Acme Trade d.o.o."), a zadatak izričito traži "bez
// izmišljanja kad je dvosmisleno" - ovde se bira konzervativnija (stroža) varijanta, navedeno u izveštaju
// kao odluka koju treba potvrditi.
//
// Izdvojeno iz mejl-banke-obrada-db.ts (Korak 8e) - ta datoteka uvozi prisma (server-only, "pg" zahteva
// Node-ove module poput "dns"), pa je ovu čistu funkciju trebalo premestiti ovde da bi je
// povezivanje-priliva.ts mogao uvesti iz "use client" komponente (StaDaUradimKartica.tsx) bez vučenja
// servera u klijentski bandl. mejl-banke-obrada-db.ts i dalje izvozi isto ime (re-export), ništa drugo se
// ne menja.
export function normalizujNazivZaPoredjenje(naziv: string): string {
  return naziv.trim().toLowerCase().replace(/\s+/g, " ");
}
