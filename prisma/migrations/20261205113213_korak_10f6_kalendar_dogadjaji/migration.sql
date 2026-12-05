-- CreateTable
CREATE TABLE "calendar_event" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "naslov" TEXT NOT NULL,
    "datum" DATE NOT NULL,
    "napomena" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "calendar_event_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "calendar_event_businessId_datum_idx" ON "calendar_event"("businessId", "datum");

-- AddForeignKey
ALTER TABLE "calendar_event" ADD CONSTRAINT "calendar_event_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "business"("id") ON DELETE CASCADE ON UPDATE CASCADE;
