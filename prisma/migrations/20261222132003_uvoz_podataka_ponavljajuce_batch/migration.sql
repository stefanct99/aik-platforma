-- AlterTable
ALTER TABLE "recurring_invoice" ADD COLUMN     "importBatchId" TEXT;

-- CreateIndex
CREATE INDEX "recurring_invoice_importBatchId_idx" ON "recurring_invoice"("importBatchId");

-- AddForeignKey
ALTER TABLE "recurring_invoice" ADD CONSTRAINT "recurring_invoice_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "import_batch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
