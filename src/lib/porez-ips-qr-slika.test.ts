import { describe, expect, it } from "vitest";
import { generisiQrSliku } from "./porez-ips-qr-slika";

const PAYLOAD =
  "K:PR|V:01|C:1|R:310123456789121186|N:Poreska uprava Republike Srbije|I:RSD4950,00|SF:253|S:Porez na paušalni prihod za 2026|RO:9712345";

describe("generisiQrSliku", () => {
  it("vraća PNG data URL (base64) sa PNG magičnim brojem na početku dekodiranih bajtova", async () => {
    const dataUrl = await generisiQrSliku(PAYLOAD);
    expect(dataUrl.startsWith("data:image/png;base64,")).toBe(true);

    const base64 = dataUrl.slice("data:image/png;base64,".length);
    const bajtovi = Buffer.from(base64, "base64");
    // PNG potpis: 89 50 4E 47 0D 0A 1A 0A
    expect(bajtovi.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  });

  it("isti payload uvek daje istu sliku (deterministički)", async () => {
    const prva = await generisiQrSliku(PAYLOAD);
    const druga = await generisiQrSliku(PAYLOAD);
    expect(prva).toBe(druga);
  });
});
