-- AlterTable
ALTER TABLE "business" ADD COLUMN     "confirmedBankDomains" TEXT[] DEFAULT ARRAY[]::TEXT[];
