import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "./prisma";
import { getNotificationSettings, setNotification, sacuvajPodsetnikeKalendara } from "./notification-settings";

const napravljeniKorisnici: string[] = [];

async function napraviKorisnika() {
  const korisnik = await prisma.user.create({
    data: { id: randomUUID(), name: "Test", email: `test-${randomUUID()}@primer.rs` },
  });
  napravljeniKorisnici.push(korisnik.id);
  return korisnik;
}

afterAll(async () => {
  await prisma.notificationSettings.deleteMany({ where: { userId: { in: napravljeniKorisnici } } });
  await prisma.user.deleteMany({ where: { id: { in: napravljeniKorisnici } } });
});

describe("getNotificationSettings", () => {
  it("podrazumevane vrednosti su tačno one iz frejma Pd4", async () => {
    const korisnik = await napraviKorisnika();
    const podesavanja = await getNotificationSettings(korisnik.id);

    expect(podesavanja.rokoviMail).toBe(true);
    expect(podesavanja.rokoviPush).toBe(true);
    expect(podesavanja.kasneMail).toBe(true);
    expect(podesavanja.kasnePush).toBe(true);
    expect(podesavanja.mejlMail).toBe(true);
    expect(podesavanja.mejlPush).toBe(true);
    expect(podesavanja.primetioMail).toBe(true);
    expect(podesavanja.primetioPush).toBe(false);
    expect(podesavanja.propisiMail).toBe(true);
    expect(podesavanja.propisiPush).toBe(false);
    expect(podesavanja.nedeljniMail).toBe(false);
    expect(podesavanja.nedeljniPush).toBe(false);
    // Korak 10f-4 (ispravka, migracija korak_10f4_rokovi_po_ponudi) - podrazumevano uključeno (isto
    // ponašanje kao generator imao PRE ovog koraka, niko nije mogao da isključi pojedinačnu ponudu).
    expect(podesavanja.rokoviSedamDana).toBe(true);
    expect(podesavanja.rokoviTriDana).toBe(true);
    expect(podesavanja.rokoviNaDan).toBe(true);
  });

  it("drugi poziv vraća isti red, ne pravi duplikat", async () => {
    const korisnik = await napraviKorisnika();
    await getNotificationSettings(korisnik.id);
    await getNotificationSettings(korisnik.id);

    const svi = await prisma.notificationSettings.findMany({ where: { userId: korisnik.id } });
    expect(svi.length).toBe(1);
  });
});

describe("setNotification", () => {
  it("menja tačno jedno polje, ostala ostaju nepromenjena", async () => {
    const korisnik = await napraviKorisnika();
    await getNotificationSettings(korisnik.id);

    await setNotification(korisnik.id, "nedeljni", "mail", true);

    const posle = await getNotificationSettings(korisnik.id);
    expect(posle.nedeljniMail).toBe(true);
    expect(posle.rokoviMail).toBe(true);
  });

  it("izolacija: izmena korisnika A ne utiče na podrazumevane vrednosti korisnika B", async () => {
    const korisnikA = await napraviKorisnika();
    const korisnikB = await napraviKorisnika();

    await setNotification(korisnikA.id, "rokovi", "mail", false);

    const podesavanjaB = await getNotificationSettings(korisnikB.id);
    expect(podesavanjaB.rokoviMail).toBe(true);
  });
});

describe("sacuvajPodsetnikeKalendara (Korak 10f-4, ispravka - panel 'Podsetnici')", () => {
  it("upisuje sva 4 polja u JEDNOM pozivu, ostala polja ostaju nepromenjena", async () => {
    const korisnik = await napraviKorisnika();
    await getNotificationSettings(korisnik.id);

    await sacuvajPodsetnikeKalendara(korisnik.id, {
      obavestenjeUAplikaciji: false,
      sedamDana: false,
      triDana: true,
      naDan: false,
    });

    const posle = await getNotificationSettings(korisnik.id);
    expect(posle.rokoviPush).toBe(false);
    expect(posle.rokoviSedamDana).toBe(false);
    expect(posle.rokoviTriDana).toBe(true);
    expect(posle.rokoviNaDan).toBe(false);
    expect(posle.rokoviMail).toBe(true); // nepromenjeno (nije deo ovog panela)
  });

  it("radi i kad red za korisnika još ne postoji (prvi put)", async () => {
    const korisnik = await napraviKorisnika();
    await sacuvajPodsetnikeKalendara(korisnik.id, {
      obavestenjeUAplikaciji: true,
      sedamDana: false,
      triDana: false,
      naDan: true,
    });

    const posle = await getNotificationSettings(korisnik.id);
    expect(posle.rokoviSedamDana).toBe(false);
    expect(posle.rokoviNaDan).toBe(true);
  });
});
