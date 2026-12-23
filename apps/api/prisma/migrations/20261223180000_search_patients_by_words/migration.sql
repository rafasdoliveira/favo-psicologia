-- The search looks for each word in the full name or in the social one, so each has its own key (SPEC-004, AC-5). The social
-- name already has it in "sort_key"; "search_key" had both names, one per line, and keeps only the first, the full name
ALTER TABLE "patients" RENAME COLUMN "search_key" TO "name_key";

UPDATE "patients" SET "name_key" = split_part("name_key", E'\n', 1)
WHERE "name_key" LIKE E'%\n%';
