-- AlterTable
ALTER TABLE "ModCase" ADD COLUMN     "unbanAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "unbanError" TEXT,
ADD COLUMN     "unbanFailedAt" TIMESTAMP(3),
ADD COLUMN     "unbanRetryAt" TIMESTAMP(3);
