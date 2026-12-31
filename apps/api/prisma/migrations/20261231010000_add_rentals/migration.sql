-- CreateTable
CREATE TABLE "rentals" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "renter_id" UUID,
    "series_id" UUID,
    "starts_at" TIMESTAMPTZ NOT NULL,
    "ends_at" TIMESTAMPTZ NOT NULL,
    "charge" TEXT NOT NULL,
    "amount" DECIMAL(7,2),
    "paid_on" DATE,
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "cancelled_at" TIMESTAMPTZ,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "rentals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "rentals_account_id_starts_at_idx" ON "rentals"("account_id", "starts_at");

-- CreateIndex
CREATE INDEX "rentals_room_id_starts_at_idx" ON "rentals"("room_id", "starts_at");

-- CreateIndex
CREATE INDEX "rentals_renter_id_idx" ON "rentals"("renter_id");

-- CreateIndex
CREATE INDEX "rentals_series_id_idx" ON "rentals"("series_id");

-- AddForeignKey
ALTER TABLE "rentals" ADD CONSTRAINT "rentals_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rentals" ADD CONSTRAINT "rentals_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rentals" ADD CONSTRAINT "rentals_renter_id_fkey" FOREIGN KEY ("renter_id") REFERENCES "renters"("id") ON DELETE NO ACTION ON UPDATE CASCADE;


-- A time that ends before it starts would never clash with another (SPEC-034)
ALTER TABLE "rentals" ADD CONSTRAINT "rentals_end_after_start" CHECK ("ends_at" > "starts_at");

-- Who rents is charged, even if zero; "Uso próprio" is not (SPEC-034, AC-10)
ALTER TABLE "rentals" ADD CONSTRAINT "rentals_amount_of_renter" CHECK (("amount" IS NULL) = ("renter_id" IS NULL));

-- Only what has a charge is paid (SPEC-034, AC-28)
ALTER TABLE "rentals" ADD CONSTRAINT "rentals_paid_with_amount" CHECK ("paid_on" IS NULL OR "amount" > 0);
