-- CreateTable
CREATE TABLE "business_logo" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "bajtovi" BYTEA NOT NULL,
    "mimeType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "business_logo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "business_logo_businessId_key" ON "business_logo"("businessId");

-- AddForeignKey
ALTER TABLE "business_logo" ADD CONSTRAINT "business_logo_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "business"("id") ON DELETE CASCADE ON UPDATE CASCADE;
