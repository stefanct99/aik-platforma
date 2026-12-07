-- Korak "Mejlovi banke 5": veličina priloga odgovora banci (u bajtovima, bez čuvanja samog fajla).
-- AlterTable
ALTER TABLE "bank_email_attachment" ADD COLUMN     "velicina" INTEGER;
