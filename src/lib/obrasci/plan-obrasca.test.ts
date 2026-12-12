// Korak "Mejlovi banke 8c" (+ popravka) - testovi za plan-obrasca.ts: izvlačenje plana (polja + natpisi) i
// otisak (fingerprint). Sintetički PDF-ovi (pdf-lib) - podaci IZMIŠLJENI, NIKAD iz test-mejlovi/obrasci/.
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { izracunajOtisakObrasca, izvuciPlanObrasca } from "./plan-obrasca";

async function pdfSaPoljima(natpis = "Naziv:"): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 300]);
  page.drawText(natpis, { x: 20, y: 250 });
  const form = doc.getForm();
  const tekstualnoPolje = form.createTextField("Naziv");
  tekstualnoPolje.addToPage(page, { x: 100, y: 240, width: 200, height: 20, borderWidth: 0 });
  const checkbox = form.createCheckBox("Donacija");
  checkbox.addToPage(page, { x: 20, y: 200, width: 15, height: 15 });
  const dugme = form.createButton("Reset");
  dugme.addToPage("Reset", page, { x: 300, y: 10, width: 60, height: 20 });
  const bajtovi = await doc.save();
  return Buffer.from(bajtovi);
}

async function ravanPdf(natpis: string, brojIzaNatpisa: string): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 300]);
  page.drawText(`${natpis} ${brojIzaNatpisa}`, { x: 20, y: 250, size: 12 });
  const bajtovi = await doc.save();
  return Buffer.from(bajtovi);
}

describe("izvuciPlanObrasca", () => {
  it("obrazac sa poljima - imaPolja=true, polja imaju ime/tip/stranicu/pravougaonik, natpisi su izvučeni", async () => {
    const plan = await izvuciPlanObrasca(await pdfSaPoljima());

    expect(plan.stranice).toEqual([{ sirina: 400, visina: 300 }]);
    expect(plan.imaPolja).toBe(true);
    expect(plan.polja).toHaveLength(3);

    const tekstualno = plan.polja.find((p) => p.ime === "Naziv");
    expect(tekstualno?.tip).toBe("tekst");
    expect(tekstualno?.stranica).toBe(0);
    expect(tekstualno?.pravougaonik).toEqual({ x: 100, y: 240, sirina: 200, visina: 20 });

    const checkbox = plan.polja.find((p) => p.ime === "Donacija");
    expect(checkbox?.tip).toBe("checkbox");

    const dugme = plan.polja.find((p) => p.ime === "Reset");
    expect(dugme?.tip).toBe("dugme");

    const natpis = plan.tekstualneStavke.find((s) => s.tekst.includes("Naziv:"));
    expect(natpis).toBeTruthy();
    expect(natpis?.stranica).toBe(0);
  });

  it("ravan obrazac (bez polja) - imaPolja=false, natpis je izvučen sa položajem", async () => {
    const plan = await izvuciPlanObrasca(await ravanPdf("Šifra osnova:", "111"));

    expect(plan.imaPolja).toBe(false);
    expect(plan.polja).toHaveLength(0);
    expect(plan.tekstualneStavke.length).toBeGreaterThan(0);
    expect(plan.tekstualneStavke[0].tekst).toContain("Šifra osnova:");
  });
});

describe("izracunajOtisakObrasca", () => {
  it("isti obrazac (ista polja/natpisi) sa DRUGAČIJIM brojevima (druga 'transakcija') daje ISTI otisak", async () => {
    const planA = await izvuciPlanObrasca(await ravanPdf("Šifra osnova:", "111"));
    const planB = await izvuciPlanObrasca(await ravanPdf("Šifra osnova:", "999999"));

    expect(izracunajOtisakObrasca(planA)).toBe(izracunajOtisakObrasca(planB));
  });

  it("promenjen natpis daje DRUGAČIJI otisak", async () => {
    const planA = await izvuciPlanObrasca(await ravanPdf("Šifra osnova:", "111"));
    const planB = await izvuciPlanObrasca(await ravanPdf("Broj fakture:", "111"));

    expect(izracunajOtisakObrasca(planA)).not.toBe(izracunajOtisakObrasca(planB));
  });

  it("dodato/uklonjeno polje daje DRUGAČIJI otisak", async () => {
    const planSaPoljima = await izvuciPlanObrasca(await pdfSaPoljima());

    const docBezPolja = await PDFDocument.create();
    const page = docBezPolja.addPage([400, 300]);
    page.drawText("Naziv:", { x: 20, y: 250 });
    const planBezPolja = await izvuciPlanObrasca(Buffer.from(await docBezPolja.save()));

    expect(izracunajOtisakObrasca(planSaPoljima)).not.toBe(izracunajOtisakObrasca(planBezPolja));
  });

  it("isti obrazac sa poljima, pozvan dva puta (iste vrednosti natpisa) - stabilan otisak", async () => {
    const planA = await izvuciPlanObrasca(await pdfSaPoljima("Naziv:"));
    const planB = await izvuciPlanObrasca(await pdfSaPoljima("Naziv:"));
    expect(izracunajOtisakObrasca(planA)).toBe(izracunajOtisakObrasca(planB));
  });
});

// "stavka_odnos" se razrešava u render-obrasca.test.ts (izracunajSlobodanProstorPoRasteru - popravka 3,
// tačka 2).
