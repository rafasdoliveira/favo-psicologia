-- AlterTable
ALTER TABLE "anamneses" ADD COLUMN     "corrected_at" TIMESTAMPTZ,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "anamnesis_versions" (
    "id" UUID NOT NULL,
    "anamnesis_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "answers" JSONB NOT NULL,
    "saved_at" TIMESTAMPTZ NOT NULL,
    "replaced_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "anamnesis_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "anamnesis_versions_anamnesis_id_number_key" ON "anamnesis_versions"("anamnesis_id", "number");

-- AddForeignKey
ALTER TABLE "anamnesis_versions" ADD CONSTRAINT "anamnesis_versions_anamnesis_id_fkey" FOREIGN KEY ("anamnesis_id") REFERENCES "anamneses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
