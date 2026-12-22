-- AlterTable
ALTER TABLE "business" ADD COLUMN     "prviUlazCompletedAt" TIMESTAMP(3),
ADD COLUMN     "prviUlazKorak" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "prviUlazUvozPodataka" BOOLEAN;

-- Postojeći nalozi (zadatak tačka 7): "Prvi ulaz" je NOVI tok, dodat posle svih dosadašnjih naloga - niko
-- se ne forsira kroz njega retroaktivno, zato se svi već postojeći redovi odmah označavaju završenim.
-- Novi redovi (budući nalozi) nastaju POSLE ove migracije i ne pogađa ih ovaj UPDATE - ostaju
-- "prviUlazCompletedAt" NULL (podrazumevana vrednost kolone), tj. prolaze kroz novi tok.
UPDATE "business" SET "prviUlazCompletedAt" = NOW() WHERE "prviUlazCompletedAt" IS NULL;
