-- AlterTable
ALTER TABLE "tax_document_upload" ADD COLUMN     "decisionId" TEXT,
ADD COLUMN     "potvrdjenoDatum" TIMESTAMP(3),
ADD COLUMN     "vrstaDokumenta" TEXT;

-- CreateIndex
CREATE INDEX "tax_document_upload_decisionId_idx" ON "tax_document_upload"("decisionId");

-- AddForeignKey
ALTER TABLE "tax_document_upload" ADD CONSTRAINT "tax_document_upload_decisionId_fkey" FOREIGN KEY ("decisionId") REFERENCES "tax_decision"("id") ON DELETE SET NULL ON UPDATE CASCADE;
