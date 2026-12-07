-- AlterTable
ALTER TABLE "business" ADD COLUMN     "autoSendMode" TEXT NOT NULL DEFAULT 'ask',
ADD COLUMN     "autoSendOdlukaDonetaAt" TIMESTAMP(3),
ADD COLUMN     "fxMode" TEXT NOT NULL DEFAULT 'proknjizi',
ADD COLUMN     "fxSellPercent" INTEGER;
