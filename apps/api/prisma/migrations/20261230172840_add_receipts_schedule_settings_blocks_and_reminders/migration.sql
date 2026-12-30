-- CreateEnum
CREATE TYPE "tax_regime" AS ENUM ('individual', 'company');

-- CreateEnum
CREATE TYPE "reminder_answer" AS ENUM ('confirmed', 'declined');

-- AlterTable
ALTER TABLE "patients" ADD COLUMN     "reminders_accepted_at" TIMESTAMPTZ;

-- CreateTable
CREATE TABLE "fiscal_data" (
    "user_id" UUID NOT NULL,
    "tax_regime" "tax_regime" NOT NULL,
    "cpf" TEXT,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "fiscal_data_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "receipt_payers" (
    "patient_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "name" TEXT,
    "relationship" TEXT,
    "cpf" TEXT,

    CONSTRAINT "receipt_payers_pkey" PRIMARY KEY ("patient_id")
);

-- CreateTable
CREATE TABLE "receipts" (
    "appointment_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "payer_name" TEXT,
    "payer_relationship" TEXT,
    "payer_cpf" TEXT,
    "issued_at" TIMESTAMPTZ,

    CONSTRAINT "receipts_pkey" PRIMARY KEY ("appointment_id")
);

-- CreateTable
CREATE TABLE "receipt_files" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "from_day" DATE NOT NULL,
    "to_day" DATE NOT NULL,
    "description" TEXT NOT NULL,
    "professional_cpf" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmed_at" TIMESTAMPTZ,

    CONSTRAINT "receipt_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "receipt_file_items" (
    "file_id" UUID NOT NULL,
    "appointment_id" UUID NOT NULL,
    "paid_on" DATE NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "payer_name" TEXT,
    "payer_relationship" TEXT,
    "payer_cpf" TEXT NOT NULL,
    "patient_cpf" TEXT NOT NULL,

    CONSTRAINT "receipt_file_items_pkey" PRIMARY KEY ("file_id","appointment_id")
);

-- CreateTable
CREATE TABLE "schedule_settings" (
    "account_id" UUID NOT NULL,
    "working_hours" JSONB NOT NULL,
    "reminders_enabled" BOOLEAN NOT NULL DEFAULT false,
    "reminder_days_before" INTEGER NOT NULL DEFAULT 1,
    "reminder_asks_answer" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "schedule_settings_pkey" PRIMARY KEY ("account_id")
);

-- CreateTable
CREATE TABLE "schedule_blocks" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "from_day" DATE NOT NULL,
    "to_day" DATE NOT NULL,
    "start_time" TEXT,
    "end_time" TEXT,
    "weekly" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "schedule_blocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reminders" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "appointment_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ NOT NULL,
    "token_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "sent_at" TIMESTAMPTZ,
    "failed_at" TIMESTAMPTZ,
    "answer" "reminder_answer",
    "answered_at" TIMESTAMPTZ,
    "answer_seen_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reminders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "receipt_payers_account_id_idx" ON "receipt_payers"("account_id");

-- CreateIndex
CREATE INDEX "receipts_account_id_idx" ON "receipts"("account_id");

-- CreateIndex
CREATE INDEX "receipt_files_account_id_user_id_created_at_idx" ON "receipt_files"("account_id", "user_id", "created_at");

-- CreateIndex
CREATE INDEX "receipt_files_user_id_idx" ON "receipt_files"("user_id");

-- CreateIndex
CREATE INDEX "receipt_file_items_appointment_id_idx" ON "receipt_file_items"("appointment_id");

-- CreateIndex
CREATE INDEX "schedule_blocks_account_id_from_day_idx" ON "schedule_blocks"("account_id", "from_day");

-- CreateIndex
CREATE UNIQUE INDEX "reminders_token_hash_key" ON "reminders"("token_hash");

-- CreateIndex
CREATE INDEX "reminders_account_id_idx" ON "reminders"("account_id");

-- CreateIndex
CREATE UNIQUE INDEX "reminders_appointment_id_starts_at_key" ON "reminders"("appointment_id", "starts_at");

-- CreateIndex
CREATE INDEX "appointments_account_id_paid_on_idx" ON "appointments"("account_id", "paid_on");

-- AddForeignKey
ALTER TABLE "fiscal_data" ADD CONSTRAINT "fiscal_data_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receipt_payers" ADD CONSTRAINT "receipt_payers_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receipt_payers" ADD CONSTRAINT "receipt_payers_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receipt_files" ADD CONSTRAINT "receipt_files_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receipt_files" ADD CONSTRAINT "receipt_files_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receipt_file_items" ADD CONSTRAINT "receipt_file_items_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "receipt_files"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receipt_file_items" ADD CONSTRAINT "receipt_file_items_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedule_settings" ADD CONSTRAINT "schedule_settings_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedule_blocks" ADD CONSTRAINT "schedule_blocks_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
