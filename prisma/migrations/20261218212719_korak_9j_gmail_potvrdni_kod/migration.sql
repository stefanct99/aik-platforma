-- CreateTable
CREATE TABLE "gmail_potvrdni_kod" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "kod" TEXT NOT NULL,
    "primljenoAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gmail_potvrdni_kod_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "gmail_potvrdni_kod_businessId_key" ON "gmail_potvrdni_kod"("businessId");

-- AddForeignKey
ALTER TABLE "gmail_potvrdni_kod" ADD CONSTRAINT "gmail_potvrdni_kod_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "business"("id") ON DELETE CASCADE ON UPDATE CASCADE;
