-- AlterTable
ALTER TABLE "notification_settings" ADD COLUMN     "rokoviNaDan" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "rokoviSedamDana" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "rokoviTriDana" BOOLEAN NOT NULL DEFAULT true;
