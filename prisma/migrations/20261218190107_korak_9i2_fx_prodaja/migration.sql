-- CreateTable
CREATE TABLE "fx_prodaja" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "bankAccountId" TEXT,
    "iznos" INTEGER NOT NULL,
    "valuta" TEXT NOT NULL,
    "adresa" TEXT NOT NULL,
    "poslatoAt" TIMESTAMP(3) NOT NULL,
    "izvor" TEXT NOT NULL,
    "bankEmailId" TEXT,
    "kurs" DOUBLE PRECISION,
    "dobijenoRsd" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fx_prodaja_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fx_prodaja_businessId_idx" ON "fx_prodaja"("businessId");

-- CreateIndex
CREATE INDEX "fx_prodaja_bankAccountId_idx" ON "fx_prodaja"("bankAccountId");

-- AddForeignKey
ALTER TABLE "fx_prodaja" ADD CONSTRAINT "fx_prodaja_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fx_prodaja" ADD CONSTRAINT "fx_prodaja_bankAccountId_fkey" FOREIGN KEY ("bankAccountId") REFERENCES "bank_account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fx_prodaja" ADD CONSTRAINT "fx_prodaja_bankEmailId_fkey" FOREIGN KEY ("bankEmailId") REFERENCES "bank_email"("id") ON DELETE SET NULL ON UPDATE CASCADE;
