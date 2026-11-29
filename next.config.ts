import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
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
