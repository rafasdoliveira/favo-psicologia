-- AlterTable
ALTER TABLE "accounts" ADD COLUMN     "search_key" TEXT;

-- The accounts that already exist: the same key as searchKey() in packages/shared for the accented letters of Portuguese;
-- a name with another accent (Å, ÿ) keeps it, and is found only with it
UPDATE "accounts" SET "search_key" = btrim(regexp_replace(lower(translate("name",
  'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
  'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn')), '\s+', ' ', 'g'))
WHERE "search_key" IS NULL;

ALTER TABLE "accounts" ALTER COLUMN "search_key" SET NOT NULL;
