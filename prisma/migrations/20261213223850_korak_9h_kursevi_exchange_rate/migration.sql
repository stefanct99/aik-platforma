-- CreateTable
CREATE TABLE "exchange_rate" (
    "id" TEXT NOT NULL,
    "rateDate" TIMESTAMP(3) NOT NULL,
    "currency" TEXT NOT NULL,
    "rate" DECIMAL(18,6) NOT NULL,
    "listNumber" INTEGER NOT NULL,
    "listDate" TIMESTAMP(3) NOT NULL,
    "source" TEXT NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exchange_rate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "exchange_rate_rateDate_currency_key" ON "exchange_rate"("rateDate", "currency");
