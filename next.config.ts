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
  // Korak 8d: @napi-rs/canvas (generisi-potpis.ts/validacija-png.ts) ima isti problem kao pdfjs-dist iznad
  // (native .node dodatak) - OVDE postaje stvaran tek kad se generisiPotpisOdImena pozove iz Server Action-a
  // (actions.ts) koji se uvozi iz klijentske komponente (PotpisModal.tsx stablo): Turbopack tada pokušava
  // da upakuje ceo lanac uvoza akcije, uključujući native dodatak, što ne radi.
  serverExternalPackages: ["pdfjs-dist", "@napi-rs/canvas"],
  // Korak 10e-1: upload rešenja Poreske uprave (do 20 MB, src/lib/tax-document-upload-db.ts) ide kroz
  // Server Action (FormData) - Next.js podrazumevano ograničava telo zahteva na 1 MB, pa bi veći fajl
  // pao na OVOJ granici pre nego što stigne do naše sopstvene provere veličine (koja bi inače ispisala
  // jasnu poruku na srpskom). 21 MB ostavlja rezervu za multipart/form-data zaglavlja (NE 20 MB tačno).
  // "Prvi ulaz" (onboarding deo 1/2): proxy.ts sada mora da hvata i /porez/:path* (zbog provere da li je
  // "Prvi ulaz" završen), pa telo ovog istog uploada sada prolazi i kroz proxy-jevo SOPSTVENO,
  // ODVOJENO ograničenje (podrazumevano 10 MB) - bez ovoga bi ga proxy odsekao PRE Server Action-a iznad.
  experimental: {
    serverActions: {
      bodySizeLimit: "21mb",
    },
    proxyClientMaxBodySize: "21mb",
  },
};

export default nextConfig;
