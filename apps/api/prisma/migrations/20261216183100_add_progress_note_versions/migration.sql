-- AlterTable
ALTER TABLE "progress_notes" ADD COLUMN     "corrected_at" TIMESTAMPTZ,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "progress_note_versions" (
    "id" UUID NOT NULL,
    "progress_note_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "appointment_id" UUID,
    "session_at" TIMESTAMPTZ NOT NULL,
    "text" TEXT NOT NULL,
    "saved_at" TIMESTAMPTZ NOT NULL,
    "replaced_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "progress_note_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "progress_note_versions_appointment_id_idx" ON "progress_note_versions"("appointment_id");

-- CreateIndex
CREATE UNIQUE INDEX "progress_note_versions_progress_note_id_number_key" ON "progress_note_versions"("progress_note_id", "number");

-- AddForeignKey
ALTER TABLE "progress_note_versions" ADD CONSTRAINT "progress_note_versions_progress_note_id_fkey" FOREIGN KEY ("progress_note_id") REFERENCES "progress_notes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "progress_note_versions" ADD CONSTRAINT "progress_note_versions_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
