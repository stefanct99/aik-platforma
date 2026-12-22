-- AlterTable
ALTER TABLE "income" ADD COLUMN     "importBatchId" TEXT;

-- AlterTable
ALTER TABLE "invoice" ADD COLUMN     "importBatchId" TEXT;

-- CreateTable
CREATE TABLE "import_batch" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'u_toku',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "committedAt" TIMESTAMP(3),

    CONSTRAINT "import_batch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_file" (
    "id" TEXT NOT NULL,
    "importBatchId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "detectedType" TEXT,
    "storageKey" TEXT,
    "status" TEXT NOT NULL DEFAULT 'cita_se',
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_file_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_invoice_row" (
    "id" TEXT NOT NULL,
    "importBatchId" TEXT NOT NULL,
    "sourceFileId" TEXT,
    "invoiceNumber" TEXT,
    "clientName" TEXT,
    "issueDate" TIMESTAMP(3),
    "amount" INTEGER,
    "currency" TEXT,
    "included" BOOLEAN NOT NULL DEFAULT true,
    "isDuplicate" BOOLEAN NOT NULL DEFAULT false,
    "duplicateReason" TEXT,
    "parseError" TEXT,
    "isRecurringCandidate" BOOLEAN NOT NULL DEFAULT false,
    "redosled" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_invoice_row_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_payment_row" (
    "id" TEXT NOT NULL,
    "importBatchId" TEXT NOT NULL,
    "sourceFileId" TEXT,
    "invoiceNumber" TEXT,
    "clientName" TEXT,
    "paymentDate" TIMESTAMP(3),
    "amount" INTEGER,
    "currency" TEXT,
    "included" BOOLEAN NOT NULL DEFAULT true,
    "isDuplicate" BOOLEAN NOT NULL DEFAULT false,
    "duplicateReason" TEXT,
    "parseError" TEXT,
    "redosled" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_payment_row_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "import_batch_businessId_idx" ON "import_batch"("businessId");

-- CreateIndex
CREATE INDEX "import_file_importBatchId_idx" ON "import_file"("importBatchId");

-- CreateIndex
CREATE INDEX "import_invoice_row_importBatchId_idx" ON "import_invoice_row"("importBatchId");

-- CreateIndex
CREATE INDEX "import_invoice_row_sourceFileId_idx" ON "import_invoice_row"("sourceFileId");

-- CreateIndex
CREATE INDEX "import_payment_row_importBatchId_idx" ON "import_payment_row"("importBatchId");

-- CreateIndex
CREATE INDEX "import_payment_row_sourceFileId_idx" ON "import_payment_row"("sourceFileId");

-- CreateIndex
CREATE INDEX "income_importBatchId_idx" ON "income"("importBatchId");

-- CreateIndex
CREATE INDEX "invoice_importBatchId_idx" ON "invoice"("importBatchId");

-- AddForeignKey
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "import_batch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "income" ADD CONSTRAINT "income_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "import_batch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_batch" ADD CONSTRAINT "import_batch_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_file" ADD CONSTRAINT "import_file_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "import_batch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_invoice_row" ADD CONSTRAINT "import_invoice_row_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "import_batch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_invoice_row" ADD CONSTRAINT "import_invoice_row_sourceFileId_fkey" FOREIGN KEY ("sourceFileId") REFERENCES "import_file"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_payment_row" ADD CONSTRAINT "import_payment_row_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "import_batch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_payment_row" ADD CONSTRAINT "import_payment_row_sourceFileId_fkey" FOREIGN KEY ("sourceFileId") REFERENCES "import_file"("id") ON DELETE SET NULL ON UPDATE CASCADE;
