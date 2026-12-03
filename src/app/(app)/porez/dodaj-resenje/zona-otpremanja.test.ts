// Korak 10e-7f: logika stanja zone za otpremanje drugog rešenja (čeka/čita se ne testira ovde - čita
// se postavlja direktno u DodajResenjeForm.tsx dok se čeka odgovor, pre nego što ova funkcija ima šta da
// vrati - ovaj fajl testira ISHOD kad odgovor stigne: ceka (uspeh) ili greska).
import { describe, expect, it } from "vitest";
import { ishodDrugogOtpremanja, PORUKA_POGRESNA_FIRMA_U_ZONI } from "./zona-otpremanja";
import type { RezultatOtpremanjaICitanja } from "@/lib/resenje-citanje-db";

const PROCITANO: RezultatOtpremanjaICitanja = {
  tip: "procitano",
  uploadId: "u1",
  fileName: "doprinosi.pdf",
  sizeBytes: 100,
  uploadi: [{ id: "u1", fileName: "doprinosi.pdf" }],
  stanjePrikaza: "potpuno",
  parsedResult: {
    godina: 2026,
    pib: "123456789",
    vrstaDokumenta: "oba",
    stavke: {
      porez: { mesecniIznosPara: 1, racunPrimaoca: "1", pozivNaBroj: "1", trebaRucnuProveru: false },
      pio: { mesecniIznosPara: 1, racunPrimaoca: "1", pozivNaBroj: "1", trebaRucnuProveru: false },
      zdravstveno: { mesecniIznosPara: 1, racunPrimaoca: "1", pozivNaBroj: "1", trebaRucnuProveru: false },
      nezaposlenost: { mesecniIznosPara: 1, racunPrimaoca: "1", pozivNaBroj: "1", trebaRucnuProveru: false },
    },
  },
  svePotpuno: true,
  vecPostojiZaGodinu: false,
  jeNovijaGodina: false,
};

describe("ishodDrugogOtpremanja", () => {
  it("'procitano' - stanje 'ceka' (gotovo, zona se više ne nudi jer ništa ne fali) + vraća pregled za ažuriranje", () => {
    const ishod = ishodDrugogOtpremanja(PROCITANO);
    expect(ishod.stanje).toEqual({ tip: "ceka" });
    expect(ishod.procitano).toBe(PROCITANO);
  });

  it("'procitano' ali I DALJE nešto fali (npr. otpremljen pogrešan tip dokumenta ponovo) - i dalje 'ceka', pregled se samo ažurira", () => {
    const josFaliDoprinosi: RezultatOtpremanjaICitanja = { ...PROCITANO, stanjePrikaza: "fali_doprinosi", svePotpuno: false };
    const ishod = ishodDrugogOtpremanja(josFaliDoprinosi);
    expect(ishod.stanje).toEqual({ tip: "ceka" });
    expect(ishod.procitano?.stanjePrikaza).toBe("fali_doprinosi");
  });

  it("'pogresna_firma' - poruka u zoni je kratka, preuzeta od postojećeg naslova (ne cela Rez5 kartica)", () => {
    const rezultat: RezultatOtpremanjaICitanja = {
      tip: "pogresna_firma",
      uploadId: "u2",
      pibNaResenju: "999999999",
      pibFirme: "123456789",
    };
    const ishod = ishodDrugogOtpremanja(rezultat);
    expect(ishod.stanje).toEqual({ tip: "greska", poruka: PORUKA_POGRESNA_FIRMA_U_ZONI });
    expect(ishod.procitano).toBeUndefined();
  });

  it("'greska' (nevalidan fajl/limit/nečitljivo/nije rešenje) - poruka se prenosi NEPROMENJENA", () => {
    const rezultat: RezultatOtpremanjaICitanja = { tip: "greska", razlog: "Fajl mora biti PDF, JPG ili PNG." };
    const ishod = ishodDrugogOtpremanja(rezultat);
    expect(ishod.stanje).toEqual({ tip: "greska", poruka: "Fajl mora biti PDF, JPG ili PNG." });
  });
});
