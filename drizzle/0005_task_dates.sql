CREATE TABLE "schedule_undos" (
	"task_id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"change_id" uuid NOT NULL,
	"snapshot" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "task_occurrences" (
	"task_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"original_date" date NOT NULL,
	"state" text NOT NULL,
	"due_date" date,
	"due_at" timestamp with time zone,
	"start_date" date,
	"start_at" timestamp with time zone,
	"time_zone" text,
	CONSTRAINT "task_occurrences_pkey" PRIMARY KEY("task_id","original_date"),
	CONSTRAINT "task_occurrences_due_check" CHECK ("task_occurrences"."due_date" is null or "task_occurrences"."due_at" is null),
	CONSTRAINT "task_occurrences_start_date_check" CHECK ("task_occurrences"."start_date" is null or ("task_occurrences"."due_date" is not null and "task_occurrences"."start_date" <= "task_occurrences"."due_date")),
	CONSTRAINT "task_occurrences_start_at_check" CHECK ("task_occurrences"."start_at" is null or ("task_occurrences"."due_at" is not null and "task_occurrences"."start_at" <= "task_occurrences"."due_at")),
	CONSTRAINT "task_occurrences_time_zone_check" CHECK (("task_occurrences"."time_zone" is null) = ("task_occurrences"."due_at" is null)),
	CONSTRAINT "task_occurrences_state_check" CHECK ("task_occurrences"."state" in ('moved', 'skipped', 'completed')),
	CONSTRAINT "task_occurrences_moved_check" CHECK (("task_occurrences"."state" = 'moved') = ("task_occurrences"."due_date" is not null or "task_occurrences"."due_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "task_repeats" (
	"task_id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"rule" text NOT NULL,
	"starts_on" date NOT NULL,
	"clock_time" time,
	"repeats_from" date NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "due_date" date;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "due_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "start_date" date;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "start_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "time_zone" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "occurrence_date" date;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "repeat_of" uuid;--> statement-breakpoint
ALTER TABLE "schedule_undos" ADD CONSTRAINT "schedule_undos_task_fk" FOREIGN KEY ("task_id","user_id") REFERENCES "public"."tasks"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_occurrences" ADD CONSTRAINT "task_occurrences_task_fk" FOREIGN KEY ("task_id","user_id") REFERENCES "public"."tasks"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_repeats" ADD CONSTRAINT "task_repeats_task_fk" FOREIGN KEY ("task_id","user_id") REFERENCES "public"."tasks"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "task_repeats_user_id_idx" ON "task_repeats" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_repeat_of_fk" FOREIGN KEY ("repeat_of","user_id") REFERENCES "public"."tasks"("id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tasks_due_date_idx" ON "tasks" USING btree ("user_id","due_date","id") WHERE "tasks"."deleted_at" is null and "tasks"."due_date" is not null;--> statement-breakpoint
CREATE INDEX "tasks_due_at_idx" ON "tasks" USING btree ("user_id","due_at","id") WHERE "tasks"."deleted_at" is null and "tasks"."due_at" is not null;--> statement-breakpoint
CREATE INDEX "tasks_start_idx" ON "tasks" USING btree ("user_id","id") WHERE "tasks"."deleted_at" is null and ("tasks"."start_date" is not null or "tasks"."start_at" is not null);--> statement-breakpoint
CREATE INDEX "tasks_repeat_of_idx" ON "tasks" USING btree ("user_id","repeat_of") WHERE "tasks"."repeat_of" is not null;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_due_check" CHECK ("tasks"."due_date" is null or "tasks"."due_at" is null);--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_start_date_check" CHECK ("tasks"."start_date" is null or ("tasks"."due_date" is not null and "tasks"."start_date" <= "tasks"."due_date"));--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_start_at_check" CHECK ("tasks"."start_at" is null or ("tasks"."due_at" is not null and "tasks"."start_at" <= "tasks"."due_at"));--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_time_zone_check" CHECK (("tasks"."time_zone" is null) = ("tasks"."due_at" is null));--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_subtask_dates_check" CHECK ("tasks"."parent_id" is null or not ("tasks"."due_date" is not null or "tasks"."due_at" is not null));