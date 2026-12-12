-- CreateTable
CREATE TABLE "business_signature" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "png" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "business_signature_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "business_signature_businessId_key" ON "business_signature"("businessId");

-- AddForeignKey
ALTER TABLE "business_signature" ADD CONSTRAINT "business_signature_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "business"("id") ON DELETE CASCADE ON UPDATE CASCADE;
