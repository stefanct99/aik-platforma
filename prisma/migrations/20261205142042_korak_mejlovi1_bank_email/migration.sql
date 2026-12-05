-- CreateTable
CREATE TABLE "bank_email" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "senderName" TEXT NOT NULL,
    "senderEmail" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "kind" TEXT NOT NULL,
    "amount" INTEGER,
    "currency" TEXT,
    "clientId" TEXT,
    "invoiceId" TEXT,
    "status" TEXT NOT NULL,
    "replyTo" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3),
    "staSamUradio" TEXT[],
    "istorija" JSONB,
    "fxProdatoAmount" INTEGER,
    "fxKurs" DOUBLE PRECISION,
    "fxDobijenoRsd" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bank_email_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bank_email_attachment" (
    "id" TEXT NOT NULL,
    "bankEmailId" TEXT NOT NULL,
    "naziv" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bank_email_attachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "bank_email_businessId_receivedAt_idx" ON "bank_email"("businessId", "receivedAt");

-- CreateIndex
CREATE INDEX "bank_email_businessId_status_idx" ON "bank_email"("businessId", "status");

-- CreateIndex
CREATE INDEX "bank_email_attachment_bankEmailId_idx" ON "bank_email_attachment"("bankEmailId");

-- AddForeignKey
ALTER TABLE "bank_email" ADD CONSTRAINT "bank_email_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bank_email" ADD CONSTRAINT "bank_email_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bank_email" ADD CONSTRAINT "bank_email_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bank_email_attachment" ADD CONSTRAINT "bank_email_attachment_bankEmailId_fkey" FOREIGN KEY ("bankEmailId") REFERENCES "bank_email"("id") ON DELETE CASCADE ON UPDATE CASCADE;
