ALTER TABLE "task_repeats" ADD COLUMN "time_zone" text;--> statement-breakpoint
ALTER TABLE "task_repeats" ADD COLUMN "start_days_before" integer;--> statement-breakpoint
ALTER TABLE "task_repeats" ADD COLUMN "start_time" time;--> statement-breakpoint
ALTER TABLE "task_repeats" ADD CONSTRAINT "task_repeats_time_zone_check" CHECK (("task_repeats"."time_zone" is null) = ("task_repeats"."clock_time" is null));--> statement-breakpoint
ALTER TABLE "task_repeats" ADD CONSTRAINT "task_repeats_start_days_before_check" CHECK ("task_repeats"."start_days_before" is null or "task_repeats"."start_days_before" >= 0);--> statement-breakpoint
ALTER TABLE "task_repeats" ADD CONSTRAINT "task_repeats_start_time_check" CHECK (("task_repeats"."start_time" is null) = ("task_repeats"."clock_time" is null or "task_repeats"."start_days_before" is null));