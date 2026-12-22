-- Search without word forms, ignoring accents (ADR 0011). `tasks.search` in the next migration uses it.
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;--> statement-breakpoint
CREATE TEXT SEARCH CONFIGURATION public.daybook (COPY = pg_catalog.simple);--> statement-breakpoint
ALTER TEXT SEARCH CONFIGURATION public.daybook
	ALTER MAPPING FOR hword, hword_part, word WITH public.unaccent, pg_catalog.simple;
