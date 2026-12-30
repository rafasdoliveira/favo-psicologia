-- DropIndex
DROP INDEX "support_tickets_account_id_user_id_last_message_at_idx";

-- DropIndex
DROP INDEX "support_tickets_status_last_message_at_idx";

-- AlterTable: the columns every ticket has are filled in below, before they are required
ALTER TABLE "support_tickets" ADD COLUMN     "closed_at" TIMESTAMPTZ,
ADD COLUMN     "closed_by" "message_author",
ADD COLUMN     "last_activity_at" TIMESTAMPTZ,
ADD COLUMN     "linked_to_id" UUID,
ADD COLUMN     "number" INTEGER,
ADD COLUMN     "search_key" TEXT,
ADD COLUMN     "waiting_since" TIMESTAMPTZ;

-- The tickets that already exist (SPEC-024, AC-25): numbered from 1001 on, in the order they were opened; only the
-- platform could close one, and when is not known; an open one had a single message without an answer, the last.
-- The key is the same as searchKey() in packages/shared for the accented letters of Portuguese
UPDATE "support_tickets" AS t SET
  "number" = o."number",
  "last_activity_at" = t."last_message_at",
  "waiting_since" = t."last_message_at",
  "closed_by" = CASE WHEN t."status" = 'closed' THEN 'platform'::"message_author" END,
  "search_key" = btrim(regexp_replace(lower(translate(t."subject",
    'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
    'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn')), '\s+', ' ', 'g'))
FROM (SELECT "id", 1000 + row_number() OVER (ORDER BY "created_at", "id") AS "number" FROM "support_tickets") AS o
WHERE o."id" = t."id";

-- A new ticket gets the number after the last
CREATE SEQUENCE "support_tickets_number_seq" AS INTEGER START 1001 OWNED BY "support_tickets"."number";
SELECT setval('"support_tickets_number_seq"', (SELECT COALESCE(MAX("number"), 1000) + 1 FROM "support_tickets"), false);

ALTER TABLE "support_tickets" ALTER COLUMN "last_activity_at" SET NOT NULL,
ALTER COLUMN "number" SET DEFAULT nextval('"support_tickets_number_seq"'),
ALTER COLUMN "number" SET NOT NULL,
ALTER COLUMN "search_key" SET NOT NULL,
ALTER COLUMN "waiting_since" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "support_tickets_number_key" ON "support_tickets"("number");

-- CreateIndex
CREATE INDEX "support_tickets_account_id_user_id_last_activity_at_idx" ON "support_tickets"("account_id", "user_id", "last_activity_at");

-- CreateIndex
CREATE INDEX "support_tickets_linked_to_id_idx" ON "support_tickets"("linked_to_id");

-- CreateIndex
CREATE INDEX "support_tickets_last_activity_at_idx" ON "support_tickets"("last_activity_at");

-- CreateIndex
CREATE INDEX "support_tickets_status_last_activity_at_idx" ON "support_tickets"("status", "last_activity_at");

-- CreateIndex
CREATE INDEX "support_tickets_status_waiting_since_idx" ON "support_tickets"("status", "waiting_since");

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_linked_to_id_fkey" FOREIGN KEY ("linked_to_id") REFERENCES "support_tickets"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
