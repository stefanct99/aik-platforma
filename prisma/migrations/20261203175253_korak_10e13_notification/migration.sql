-- CreateTable
CREATE TABLE "notification" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "tip" TEXT NOT NULL,
    "naslov" TEXT NOT NULL,
    "tekst" TEXT NOT NULL,
    "vremeNastanka" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "procitano" BOOLEAN NOT NULL DEFAULT false,
    "akcijaNaziv" TEXT,
    "akcijaAdresa" TEXT,
    "obavezaKljuc" TEXT NOT NULL,
    "vrstaPodsetnika" TEXT NOT NULL,

    CONSTRAINT "notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notification_businessId_procitano_idx" ON "notification"("businessId", "procitano");

-- CreateIndex
CREATE UNIQUE INDEX "notification_businessId_obavezaKljuc_vrstaPodsetnika_key" ON "notification"("businessId", "obavezaKljuc", "vrstaPodsetnika");

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "business"("id") ON DELETE CASCADE ON UPDATE CASCADE;
