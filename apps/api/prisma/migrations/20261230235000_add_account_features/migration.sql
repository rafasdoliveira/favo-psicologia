-- AlterTable
ALTER TABLE "accounts" ADD COLUMN     "document" TEXT,
ADD COLUMN     "sees_patients" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "sublets_rooms" BOOLEAN NOT NULL DEFAULT false;


-- Prisma has no check constraints in the schema: an account always has something it can do (SPEC-032)
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_with_a_feature" CHECK ("sees_patients" OR "sublets_rooms");

-- Who only sublets rooms has no CRP, which is now required by the service (SPEC-032, AC-3); its two columns still go together
ALTER TABLE "users" DROP CONSTRAINT "users_psychologist_complete";
ALTER TABLE "users" ADD CONSTRAINT "users_with_account_complete" CHECK (
  "platform_admin" OR ("password_hash" IS NOT NULL AND "terms_accepted_at" IS NOT NULL AND "terms_version" IS NOT NULL)
);
ALTER TABLE "users" ADD CONSTRAINT "users_crp_with_its_key" CHECK (("crp" IS NULL) = ("crp_key" IS NULL));
