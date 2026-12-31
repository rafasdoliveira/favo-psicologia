-- AlterTable
ALTER TABLE "renters" ADD COLUMN     "invite_expires_at" TIMESTAMPTZ,
ADD COLUMN     "invite_token_hash" TEXT,
ADD COLUMN     "linked_account_id" UUID,
ADD COLUMN     "linked_at" TIMESTAMPTZ;

-- CreateTable
CREATE TABLE "room_requests" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "requester_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "crp" TEXT NOT NULL,
    "crp_key" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "message" TEXT,
    "weekday" INTEGER,
    "shift" TEXT NOT NULL,
    "starts_on" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'waiting',
    "waiting" BOOLEAN DEFAULT true,
    "answered_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "room_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "room_requests_account_id_created_at_idx" ON "room_requests"("account_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "room_requests_requester_id_room_id_waiting_key" ON "room_requests"("requester_id", "room_id", "waiting");

-- CreateIndex
CREATE UNIQUE INDEX "renters_invite_token_hash_key" ON "renters"("invite_token_hash");

-- CreateIndex
CREATE INDEX "renters_linked_account_id_idx" ON "renters"("linked_account_id");

-- CreateIndex
CREATE UNIQUE INDEX "renters_account_id_linked_account_id_key" ON "renters"("account_id", "linked_account_id");

-- AddForeignKey
ALTER TABLE "room_requests" ADD CONSTRAINT "room_requests_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_requests" ADD CONSTRAINT "room_requests_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_requests" ADD CONSTRAINT "room_requests_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "renters" ADD CONSTRAINT "renters_linked_account_id_fkey" FOREIGN KEY ("linked_account_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
