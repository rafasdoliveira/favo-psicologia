-- DropIndex
DROP INDEX "users_crp_key";

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "crp_key" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "users_crp_key_key" ON "users"("crp_key");

