-- CreateTable
CREATE TABLE "tax_document_upload" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ucitano',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tax_document_upload_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tax_document_upload_businessId_idx" ON "tax_document_upload"("businessId");

-- AddForeignKey
ALTER TABLE "tax_document_upload" ADD CONSTRAINT "tax_document_upload_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "business"("id") ON DELETE CASCADE ON UPDATE CASCADE;
