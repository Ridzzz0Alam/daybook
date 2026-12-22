CREATE TABLE "folders" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"position" text COLLATE "C" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "folders_id_user_id_key" UNIQUE("id","user_id"),
	CONSTRAINT "folders_name_check" CHECK (char_length("folders"."name") between 1 and 100)
);
--> statement-breakpoint
CREATE TABLE "list_columns" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"list_id" uuid NOT NULL,
	"name" text NOT NULL,
	"position" text COLLATE "C" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "list_columns_id_list_id_user_id_key" UNIQUE("id","list_id","user_id"),
	CONSTRAINT "list_columns_name_check" CHECK (char_length("list_columns"."name") between 1 and 100)
);
--> statement-breakpoint
CREATE TABLE "lists" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"folder_id" uuid,
	"name" text NOT NULL,
	"position" text COLLATE "C" NOT NULL,
	"is_inbox" boolean DEFAULT false NOT NULL,
	"view" text DEFAULT 'list' NOT NULL,
	"deleted_at" timestamp with time zone,
	"deletion_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lists_id_user_id_key" UNIQUE("id","user_id"),
	CONSTRAINT "lists_name_check" CHECK (char_length("lists"."name") between 1 and 100),
	CONSTRAINT "lists_view_check" CHECK ("lists"."view" in ('list', 'board'))
);
--> statement-breakpoint
CREATE TABLE "tags" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tags_id_user_id_key" UNIQUE("id","user_id"),
	CONSTRAINT "tags_name_check" CHECK (char_length("tags"."name") between 1 and 50)
);
--> statement-breakpoint
CREATE TABLE "task_tags" (
	"tag_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	CONSTRAINT "task_tags_pkey" PRIMARY KEY("tag_id","task_id")
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"list_id" uuid NOT NULL,
	"parent_id" uuid,
	"column_id" uuid,
	"title" text NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"priority" smallint DEFAULT 0 NOT NULL,
	"position" text COLLATE "C" NOT NULL,
	"completed_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"deletion_id" uuid,
	"search" "tsvector" GENERATED ALWAYS AS (setweight(to_tsvector('public.daybook'::regconfig, "tasks"."title"), 'A') || setweight(to_tsvector('public.daybook'::regconfig, "tasks"."notes"), 'B')) STORED NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tasks_id_user_id_key" UNIQUE("id","user_id"),
	CONSTRAINT "tasks_title_check" CHECK (char_length("tasks"."title") between 1 and 500),
	CONSTRAINT "tasks_notes_check" CHECK (char_length("tasks"."notes") <= 20000),
	CONSTRAINT "tasks_priority_check" CHECK ("tasks"."priority" between 0 and 3)
);
--> statement-breakpoint
ALTER TABLE "folders" ADD CONSTRAINT "folders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "list_columns" ADD CONSTRAINT "list_columns_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "list_columns" ADD CONSTRAINT "list_columns_list_fk" FOREIGN KEY ("list_id","user_id") REFERENCES "public"."lists"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lists" ADD CONSTRAINT "lists_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lists" ADD CONSTRAINT "lists_folder_fk" FOREIGN KEY ("folder_id","user_id") REFERENCES "public"."folders"("id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tags" ADD CONSTRAINT "tags_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_tags" ADD CONSTRAINT "task_tags_tag_fk" FOREIGN KEY ("tag_id","user_id") REFERENCES "public"."tags"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_tags" ADD CONSTRAINT "task_tags_task_fk" FOREIGN KEY ("task_id","user_id") REFERENCES "public"."tasks"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_list_fk" FOREIGN KEY ("list_id","user_id") REFERENCES "public"."lists"("id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_column_fk" FOREIGN KEY ("column_id","list_id","user_id") REFERENCES "public"."list_columns"("id","list_id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_parent_fk" FOREIGN KEY ("parent_id","user_id") REFERENCES "public"."tasks"("id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "folders_user_id_position_idx" ON "folders" USING btree ("user_id","position");--> statement-breakpoint
CREATE INDEX "list_columns_user_id_list_id_position_idx" ON "list_columns" USING btree ("user_id","list_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "lists_one_inbox_key" ON "lists" USING btree ("user_id") WHERE "lists"."is_inbox";--> statement-breakpoint
CREATE INDEX "lists_user_id_position_idx" ON "lists" USING btree ("user_id","position");--> statement-breakpoint
CREATE INDEX "lists_trash_idx" ON "lists" USING btree ("user_id","deleted_at" DESC NULLS FIRST,"id") WHERE "lists"."deletion_id" = "lists"."id";--> statement-breakpoint
CREATE UNIQUE INDEX "tags_user_id_lower_name_key" ON "tags" USING btree ("user_id",lower("name"));--> statement-breakpoint
CREATE INDEX "task_tags_task_id_idx" ON "task_tags" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "tasks_open_idx" ON "tasks" USING btree ("user_id","list_id","position","id") WHERE "tasks"."completed_at" is null and "tasks"."deleted_at" is null and "tasks"."parent_id" is null;--> statement-breakpoint
CREATE INDEX "tasks_completed_idx" ON "tasks" USING btree ("user_id","list_id","completed_at" DESC NULLS FIRST,"id") WHERE "tasks"."completed_at" is not null and "tasks"."deleted_at" is null and "tasks"."parent_id" is null;--> statement-breakpoint
CREATE INDEX "tasks_position_idx" ON "tasks" USING btree ("user_id","list_id","position");--> statement-breakpoint
CREATE INDEX "tasks_subtasks_idx" ON "tasks" USING btree ("user_id","parent_id","position") WHERE "tasks"."parent_id" is not null;--> statement-breakpoint
CREATE INDEX "tasks_trash_idx" ON "tasks" USING btree ("user_id","deleted_at" DESC NULLS FIRST,"id") WHERE "tasks"."deletion_id" = "tasks"."id";--> statement-breakpoint
CREATE INDEX "tasks_deletion_idx" ON "tasks" USING btree ("user_id","deletion_id") WHERE "tasks"."deleted_at" is not null;--> statement-breakpoint
CREATE INDEX "tasks_search_idx" ON "tasks" USING gin ("search");