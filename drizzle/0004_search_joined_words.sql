-- Punctuation becomes spaces, so that "eggs" finds "milk/eggs" (ADR 0011). Postgres fills the new column from title and notes.
-- Dropping the column drops its index too. drizzle-kit did not add it again, so the last statement does.
ALTER TABLE "tasks" drop column "search";--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "search" "tsvector" GENERATED ALWAYS AS (setweight(to_tsvector('public.daybook'::regconfig, translate("tasks"."title", '!"#$%&''()*+,-./:;<=>?@[\]^_`{|}~', repeat(' ', 32))), 'A') || setweight(to_tsvector('public.daybook'::regconfig, translate("tasks"."notes", '!"#$%&''()*+,-./:;<=>?@[\]^_`{|}~', repeat(' ', 32))), 'B')) STORED NOT NULL;--> statement-breakpoint
CREATE INDEX "tasks_search_idx" ON "tasks" USING gin ("search");
