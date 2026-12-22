-- CreateTable
CREATE TABLE "pocetna_raspored" (
    "userId" TEXT NOT NULL,
    "sekcije" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pocetna_raspored_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "pocetna_raspored" ADD CONSTRAINT "pocetna_raspored_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
