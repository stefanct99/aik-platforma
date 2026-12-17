-- AlterTable
ALTER TABLE "bank_email_attachment" ADD COLUMN     "bajtovi" BYTEA;

-- CreateTable
CREATE TABLE "form_template" (
    "id" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "tip" TEXT NOT NULL,
    "mapa" JSONB NOT NULL,
    "izvor" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "form_template_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "form_template_fingerprint_key" ON "form_template"("fingerprint");
