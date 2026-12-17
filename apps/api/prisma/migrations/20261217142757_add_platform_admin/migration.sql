-- AlterTable
ALTER TABLE "sessions" ALTER COLUMN "account_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "platform_admin" BOOLEAN NOT NULL DEFAULT false,
ALTER COLUMN "crp" DROP NOT NULL,
ALTER COLUMN "password_hash" DROP NOT NULL,
ALTER COLUMN "terms_accepted_at" DROP NOT NULL,
ALTER COLUMN "terms_version" DROP NOT NULL,
ALTER COLUMN "crp_key" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "sessions_account_id_idx" ON "sessions"("account_id");

-- Prisma has no check constraints in the schema: only a platform admin may lack these (SPEC-014, AC-3)
ALTER TABLE "users" ADD CONSTRAINT "users_psychologist_complete" CHECK (
  "platform_admin" OR (
    "crp" IS NOT NULL AND "crp_key" IS NOT NULL AND "password_hash" IS NOT NULL
    AND "terms_accepted_at" IS NOT NULL AND "terms_version" IS NOT NULL
  )
);
