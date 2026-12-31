-- CreateEnum
CREATE TYPE "PlaceAmenity" AS ENUM ('accessible_entrance', 'reception', 'wifi', 'parking');

-- CreateEnum
CREATE TYPE "RoomAmenity" AS ENUM ('soundproofing', 'children_material', 'couch');

-- CreateTable
CREATE TABLE "clinic_places" (
    "account_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "zip_code" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "street" TEXT NOT NULL,
    "district" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "amenities" "PlaceAmenity"[],
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "clinic_places_pkey" PRIMARY KEY ("account_id")
);

-- CreateTable
CREATE TABLE "rooms" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "name_key" TEXT NOT NULL,
    "seats" INTEGER NOT NULL,
    "hourly_price" DECIMAL(7,2),
    "shift_price" DECIMAL(7,2),
    "amenities" "RoomAmenity"[],
    "listed" BOOLEAN NOT NULL,
    "out_of_use" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "renters" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "crp" TEXT,
    "crp_key" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "renters_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "rooms_account_id_name_key_key" ON "rooms"("account_id", "name_key");

-- CreateIndex
CREATE UNIQUE INDEX "renters_account_id_crp_key_key" ON "renters"("account_id", "crp_key");

-- AddForeignKey
ALTER TABLE "clinic_places" ADD CONSTRAINT "clinic_places_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "renters" ADD CONSTRAINT "renters_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- A room without any price could not be sublet (SPEC-033, AC-10)
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_with_a_price" CHECK ("hourly_price" IS NOT NULL OR "shift_price" IS NOT NULL);
