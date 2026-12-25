CREATE TABLE "note_versions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"text" text NOT NULL,
	"hlc" text,
	"dismissed" boolean DEFAULT false NOT NULL,
	"field_clocks" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sync_changes" (
	"user_id" uuid NOT NULL,
	"entity" text NOT NULL,
	"id" uuid NOT NULL,
	"seq" bigint,
	CONSTRAINT "sync_changes_pkey" PRIMARY KEY("user_id","entity","id")
);
--> statement-breakpoint
CREATE TABLE "sync_counters" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"last" bigint DEFAULT 0 NOT NULL,
	"latest_hlc" text
);
--> statement-breakpoint
CREATE TABLE "sync_mutations" (
	"user_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"status" text NOT NULL,
	"code" text,
	"merged_from" uuid,
	"merged_into" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sync_mutations_pkey" PRIMARY KEY("user_id","id"),
	CONSTRAINT "sync_mutations_code_check" CHECK (("sync_mutations"."status" = 'rejected') = ("sync_mutations"."code" is not null)),
	CONSTRAINT "sync_mutations_merged_check" CHECK (("sync_mutations"."status" = 'merged') = ("sync_mutations"."merged_from" is not null and "sync_mutations"."merged_into" is not null))
);
--> statement-breakpoint
ALTER TABLE "folders" ADD COLUMN "field_clocks" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "list_columns" ADD COLUMN "field_clocks" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "lists" ADD COLUMN "field_clocks" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "tags" ADD COLUMN "field_clocks" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "field_clocks" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "note_versions" ADD CONSTRAINT "note_versions_task_fk" FOREIGN KEY ("task_id","user_id") REFERENCES "public"."tasks"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_changes" ADD CONSTRAINT "sync_changes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_counters" ADD CONSTRAINT "sync_counters_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_mutations" ADD CONSTRAINT "sync_mutations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "note_versions_task_id_idx" ON "note_versions" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "sync_changes_seq_idx" ON "sync_changes" USING btree ("user_id","seq","entity","id");--> statement-breakpoint
CREATE INDEX "sync_mutations_merged_idx" ON "sync_mutations" USING btree ("user_id","merged_from") WHERE "sync_mutations"."merged_from" is not null;--> statement-breakpoint
-- Triggers: every write to a synced table marks its row in "sync_changes", whichever code made it.
-- Arguments: the kind of thing, and the column with its id. Without the join, deleting a user would fail: their rows are deleted after them.
CREATE FUNCTION "mark_sync_changes"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	EXECUTE format(
		'INSERT INTO sync_changes (user_id, entity, id)
		SELECT DISTINCT changed.user_id, %L, changed.%I FROM changed JOIN users ON users.id = changed.user_id ORDER BY 1, 3
		ON CONFLICT (user_id, entity, id) DO UPDATE SET seq = NULL WHERE sync_changes.seq IS NOT NULL',
		TG_ARGV[0], TG_ARGV[1]
	);
	RETURN NULL;
END;
$$;
--> statement-breakpoint
-- Runs at the commit, when nothing else will be locked any more. The row in "sync_counters" stays locked until the commit is done, so
-- the numbers of a user become visible in their order. All rows of a transaction get the same number: the first call does it.
CREATE FUNCTION "number_sync_changes"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
	next_seq bigint;
BEGIN
	PERFORM 1 FROM sync_changes WHERE user_id = NEW.user_id AND entity = NEW.entity AND id = NEW.id AND seq IS NULL;
	IF NOT FOUND THEN
		RETURN NULL;
	END IF;
	INSERT INTO sync_counters (user_id, last) VALUES (NEW.user_id, 1)
	ON CONFLICT (user_id) DO UPDATE SET last = sync_counters.last + 1
	RETURNING last INTO next_seq;
	UPDATE sync_changes SET seq = next_seq WHERE user_id = NEW.user_id AND seq IS NULL;
	RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "sync_changes_number" AFTER INSERT OR UPDATE ON "sync_changes" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.seq IS NULL) EXECUTE FUNCTION "number_sync_changes"();
--> statement-breakpoint
CREATE TRIGGER "folders_sync_insert" AFTER INSERT ON "folders" REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('folder', 'id');
--> statement-breakpoint
CREATE TRIGGER "folders_sync_update" AFTER UPDATE ON "folders" REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('folder', 'id');
--> statement-breakpoint
CREATE TRIGGER "folders_sync_delete" AFTER DELETE ON "folders" REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('folder', 'id');
--> statement-breakpoint
CREATE TRIGGER "lists_sync_insert" AFTER INSERT ON "lists" REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('list', 'id');
--> statement-breakpoint
CREATE TRIGGER "lists_sync_update" AFTER UPDATE ON "lists" REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('list', 'id');
--> statement-breakpoint
CREATE TRIGGER "lists_sync_delete" AFTER DELETE ON "lists" REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('list', 'id');
--> statement-breakpoint
CREATE TRIGGER "list_columns_sync_insert" AFTER INSERT ON "list_columns" REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('column', 'id');
--> statement-breakpoint
CREATE TRIGGER "list_columns_sync_update" AFTER UPDATE ON "list_columns" REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('column', 'id');
--> statement-breakpoint
CREATE TRIGGER "list_columns_sync_delete" AFTER DELETE ON "list_columns" REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('column', 'id');
--> statement-breakpoint
CREATE TRIGGER "tags_sync_insert" AFTER INSERT ON "tags" REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('tag', 'id');
--> statement-breakpoint
CREATE TRIGGER "tags_sync_update" AFTER UPDATE ON "tags" REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('tag', 'id');
--> statement-breakpoint
CREATE TRIGGER "tags_sync_delete" AFTER DELETE ON "tags" REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('tag', 'id');
--> statement-breakpoint
CREATE TRIGGER "tasks_sync_insert" AFTER INSERT ON "tasks" REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('task', 'id');
--> statement-breakpoint
CREATE TRIGGER "tasks_sync_update" AFTER UPDATE ON "tasks" REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('task', 'id');
--> statement-breakpoint
CREATE TRIGGER "tasks_sync_delete" AFTER DELETE ON "tasks" REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('task', 'id');
--> statement-breakpoint
CREATE TRIGGER "task_tags_sync_insert" AFTER INSERT ON "task_tags" REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('task', 'task_id');
--> statement-breakpoint
CREATE TRIGGER "task_tags_sync_update" AFTER UPDATE ON "task_tags" REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('task', 'task_id');
--> statement-breakpoint
CREATE TRIGGER "task_tags_sync_delete" AFTER DELETE ON "task_tags" REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('task', 'task_id');
--> statement-breakpoint
CREATE TRIGGER "task_repeats_sync_insert" AFTER INSERT ON "task_repeats" REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('task', 'task_id');
--> statement-breakpoint
CREATE TRIGGER "task_repeats_sync_update" AFTER UPDATE ON "task_repeats" REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('task', 'task_id');
--> statement-breakpoint
CREATE TRIGGER "task_repeats_sync_delete" AFTER DELETE ON "task_repeats" REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('task', 'task_id');
--> statement-breakpoint
CREATE TRIGGER "task_occurrences_sync_insert" AFTER INSERT ON "task_occurrences" REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('task', 'task_id');
--> statement-breakpoint
CREATE TRIGGER "task_occurrences_sync_update" AFTER UPDATE ON "task_occurrences" REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('task', 'task_id');
--> statement-breakpoint
CREATE TRIGGER "task_occurrences_sync_delete" AFTER DELETE ON "task_occurrences" REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('task', 'task_id');
--> statement-breakpoint
CREATE TRIGGER "note_versions_sync_insert" AFTER INSERT ON "note_versions" REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('noteVersion', 'id');
--> statement-breakpoint
CREATE TRIGGER "note_versions_sync_update" AFTER UPDATE ON "note_versions" REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('noteVersion', 'id');
--> statement-breakpoint
CREATE TRIGGER "note_versions_sync_delete" AFTER DELETE ON "note_versions" REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION "mark_sync_changes"('noteVersion', 'id');
--> statement-breakpoint
-- What is there already counts as changed now.
INSERT INTO "sync_changes" ("user_id", "entity", "id")
SELECT "user_id", 'folder', "id" FROM "folders"
UNION ALL SELECT "user_id", 'list', "id" FROM "lists"
UNION ALL SELECT "user_id", 'column', "id" FROM "list_columns"
UNION ALL SELECT "user_id", 'tag', "id" FROM "tags"
UNION ALL SELECT "user_id", 'task', "id" FROM "tasks";
