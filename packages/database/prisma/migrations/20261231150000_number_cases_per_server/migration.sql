-- Case numbers used to be the row id, shared by every server. Existing cases
-- keep the number staff already know; each server counts on from there.
ALTER TABLE "ModCase" ADD COLUMN "number" INTEGER;
UPDATE "ModCase" SET "number" = "id";
ALTER TABLE "ModCase" ALTER COLUMN "number" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "ModCase_guildId_number_key" ON "ModCase"("guildId", "number");

-- CreateTable
CREATE TABLE "ModCaseCounter" (
    "guildId" TEXT NOT NULL,
    "last" INTEGER NOT NULL,

    CONSTRAINT "ModCaseCounter_pkey" PRIMARY KEY ("guildId")
);

-- Start above every number ever used, not just this server's highest surviving
-- case, so a deleted case's number is never given to a new one.
INSERT INTO "ModCaseCounter" ("guildId", "last")
SELECT DISTINCT "guildId", (SELECT "last_value" FROM "ModCase_id_seq")::INTEGER FROM "ModCase";
