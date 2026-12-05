-- Korak "Mejlovi banke 2": sprečavanje dupliranja istog primljenog mejla (dedupeKey, mejl-banke-obrada-db.ts).
-- Jedinstvenost je PO FIRMI (businessId, dedupeKey), ne globalno (vidi schema.prisma za objašnjenje).
-- AlterTable
ALTER TABLE "bank_email" ADD COLUMN     "dedupeKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "bank_email_businessId_dedupeKey_key" ON "bank_email"("businessId", "dedupeKey");
