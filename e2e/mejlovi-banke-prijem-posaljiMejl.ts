// Deljene pomoćne funkcije za simulaciju STVARNOG prijema mejla banke (vidi mejlovi-banke-prijem.spec.ts).
// Izdvojeno u običan (ne .spec.ts) modul (Korak 6c, dopuna) da bi i e2e/mejlovi-banke-auto-slanje.spec.ts
// mogao da ih ponovo iskoristi - uvoz jednog .spec.ts fajla iz drugog bi naterao Playwright da ponovo
// registruje testove odavde unutar fajla koji uvozi, pa je ovo premešteno ovde (ista konvencija kao
// e2e/db.ts, e2e/hex.ts, e2e/test-env.ts, e2e/auth.setup.ts).
import { composeInboundAddress } from "../src/lib/inbound-mail";

const TAJNA = process.env.INBOUND_MAIL_SECRET;

export function osnovnoTelo(telo: Partial<{ from: string; subject: string; text: string; messageId: string }>) {
  return {
    from: "Erste Bank <obavestenja@erstebank.rs>",
    subject: "Priliv na račun",
    text: "Nebitan tekst.",
    attachments: [] as unknown[],
    ...telo,
  };
}

export async function posaljiMejl(
  page: import("@playwright/test").Page,
  inboundSlug: string,
  inboundCode: string,
  telo: ReturnType<typeof osnovnoTelo>,
) {
  return page.request.post("/api/prijem-mejla", {
    headers: { "x-inbound-secret": TAJNA ?? "" },
    data: { to: composeInboundAddress(inboundSlug, inboundCode), ...telo },
  });
}
