-- Korak "Mejlovi banke 2", ispravka: indeks za brzo brojanje mejlova banke po firmi u poslednjem satu
-- (limit NAJVISE_MEJLOVA_BANKE_NA_SAT, mejl-banke-obrada-db.ts).
-- CreateIndex
CREATE INDEX "bank_email_businessId_createdAt_idx" ON "bank_email"("businessId", "createdAt");
