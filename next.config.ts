import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Korak 8b: pdfjs-dist (broj stranica PDF priloga, mejl-banke-citanje.ts) se koristi SAMO na serveru i
  // ima sopstvenu (Node-svesnu) logiku oko worker-a - webpack bundlovanje te logike pokvari ("Setting up
  // fake worker failed", worker chunk se ne razrešava ispravno). serverExternalPackages isključuje paket iz
  // bundlovanja na serveru (obično require/import u trenutku izvršavanja, nepromenjen) - isti princip kao
  // za druge pakete sa internim dynamic require/worker logikom (npr. sharp, canvas).
  serverExternalPackages: ["pdfjs-dist"],
  // Korak 10e-1: upload rešenja Poreske uprave (do 20 MB, src/lib/tax-document-upload-db.ts) ide kroz
  // Server Action (FormData) - Next.js podrazumevano ograničava telo zahteva na 1 MB, pa bi veći fajl
  // pao na OVOJ granici pre nego što stigne do naše sopstvene provere veličine (koja bi inače ispisala
  // jasnu poruku na srpskom). 21 MB ostavlja rezervu za multipart/form-data zaglavlja (NE 20 MB tačno).
  experimental: {
    serverActions: {
      bodySizeLimit: "21mb",
    },
  },
};

export default nextConfig;
