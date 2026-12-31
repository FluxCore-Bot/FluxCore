-- CreateTable
CREATE TABLE "ModCaseEdit" (
    "id" SERIAL NOT NULL,
    "caseId" INTEGER NOT NULL,
    "editorId" TEXT NOT NULL,
    "previousReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ModCaseEdit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ModCaseEdit_caseId_idx" ON "ModCaseEdit"("caseId");

-- AddForeignKey
ALTER TABLE "ModCaseEdit" ADD CONSTRAINT "ModCaseEdit_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "ModCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;
