-- AlterTable
ALTER TABLE "import_batch" ADD COLUMN     "revertedAt" TIMESTAMP(3),
ADD COLUMN     "revertedByUserId" TEXT;

-- AlterTable
ALTER TABLE "income" ADD COLUMN     "dirano" TEXT;

-- AlterTable
ALTER TABLE "invoice" ADD COLUMN     "dirano" TEXT;

-- AlterTable
ALTER TABLE "recurring_invoice" ADD COLUMN     "dirano" TEXT;
