-- AlterTable
ALTER TABLE "appointments" ADD COLUMN     "fee_before_missed" DECIMAL(10,2),
ADD COLUMN     "missed" TEXT;

-- CreateTable
CREATE TABLE "care_records" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "psychologist_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "care_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "care_contracts" (
    "id" UUID NOT NULL,
    "care_record_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "form" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "fee" DECIMAL(10,2) NOT NULL,
    "frequency" TEXT NOT NULL,
    "modality" TEXT NOT NULL,
    "missed_charged" BOOLEAN NOT NULL,
    "notice" TEXT,
    "other" TEXT,
    "saved_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "care_contracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "care_goals" (
    "id" UUID NOT NULL,
    "care_record_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "demand" TEXT NOT NULL,
    "goals" TEXT NOT NULL,
    "review_on" DATE,
    "saved_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "care_goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "care_referrals" (
    "id" UUID NOT NULL,
    "care_record_id" UUID NOT NULL,
    "area" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "professional" TEXT,
    "reason" TEXT NOT NULL,
    "continues" BOOLEAN NOT NULL,
    "saved_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "care_referrals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "care_closings" (
    "id" UUID NOT NULL,
    "care_record_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "summary" TEXT NOT NULL,
    "saved_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resumed_at" TIMESTAMPTZ,

    CONSTRAINT "care_closings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "care_records_patient_id_key" ON "care_records"("patient_id");

-- CreateIndex
CREATE INDEX "care_records_account_id_idx" ON "care_records"("account_id");

-- CreateIndex
CREATE INDEX "care_records_psychologist_id_idx" ON "care_records"("psychologist_id");

-- CreateIndex
CREATE UNIQUE INDEX "care_contracts_care_record_id_version_key" ON "care_contracts"("care_record_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "care_goals_care_record_id_version_key" ON "care_goals"("care_record_id", "version");

-- CreateIndex
CREATE INDEX "care_referrals_care_record_id_idx" ON "care_referrals"("care_record_id");

-- CreateIndex
CREATE INDEX "care_closings_care_record_id_idx" ON "care_closings"("care_record_id");

-- AddForeignKey
ALTER TABLE "care_records" ADD CONSTRAINT "care_records_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "care_records" ADD CONSTRAINT "care_records_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "care_records" ADD CONSTRAINT "care_records_psychologist_id_fkey" FOREIGN KEY ("psychologist_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "care_contracts" ADD CONSTRAINT "care_contracts_care_record_id_fkey" FOREIGN KEY ("care_record_id") REFERENCES "care_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "care_goals" ADD CONSTRAINT "care_goals_care_record_id_fkey" FOREIGN KEY ("care_record_id") REFERENCES "care_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "care_referrals" ADD CONSTRAINT "care_referrals_care_record_id_fkey" FOREIGN KEY ("care_record_id") REFERENCES "care_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "care_closings" ADD CONSTRAINT "care_closings_care_record_id_fkey" FOREIGN KEY ("care_record_id") REFERENCES "care_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
