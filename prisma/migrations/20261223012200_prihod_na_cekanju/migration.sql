-- AlterTable
ALTER TABLE "business" ADD COLUMN     "prihodUpisivanjeMode" TEXT NOT NULL DEFAULT 'na_cekanju';

-- AlterTable
ALTER TABLE "income" ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'potvrdjen';
