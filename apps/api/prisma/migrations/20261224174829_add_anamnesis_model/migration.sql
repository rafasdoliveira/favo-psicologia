-- CreateEnum
CREATE TYPE "anamnesis_model" AS ENUM ('child_adolescent', 'adult');

-- AlterTable
ALTER TABLE "anamneses" ADD COLUMN     "model" "anamnesis_model" NOT NULL DEFAULT 'child_adolescent';
