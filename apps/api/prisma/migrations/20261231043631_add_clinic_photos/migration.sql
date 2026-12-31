-- CreateTable
CREATE TABLE "clinic_photos" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "room_id" UUID,
    "caption" TEXT,
    "file_key" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clinic_photos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "clinic_photos_file_key_key" ON "clinic_photos"("file_key");

-- CreateIndex
CREATE INDEX "clinic_photos_account_id_created_at_idx" ON "clinic_photos"("account_id", "created_at");

-- CreateIndex
CREATE INDEX "clinic_photos_room_id_idx" ON "clinic_photos"("room_id");

-- AddForeignKey
ALTER TABLE "clinic_photos" ADD CONSTRAINT "clinic_photos_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "clinic_places"("account_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinic_photos" ADD CONSTRAINT "clinic_photos_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
