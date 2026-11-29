// Slika IPS QR koda iz payload-a (Korak 10c-3) - paket "qrcode" (QRCode.toDataURL), radi na Node-u BEZ
// native "canvas" zavisnosti (ugrađeni PNG renderer preko pngjs) - bezbedno za server komponentu/server
// akciju, nema dodatni klijentski JS. Bela pozadina i tiha zona (margin) FIKSNI, nezavisno od teme
// aplikacije - QR mora da bude skenabilan iz bankarske aplikacije u oba slučaja (zadatak).
import QRCode from "qrcode";

export async function generisiQrSliku(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    errorCorrectionLevel: "M",
    margin: 3,
    width: 320,
    color: { dark: "#000000ff", light: "#ffffffff" },
  });
}
