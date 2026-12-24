import { z } from "zod";
import type { TaskDates } from "./schedule";
import { isNotes, isTitle } from "./text-rules";

/** 0 none, 1 low, 2 medium, 3 high. */
export type Priority = 0 | 1 | 2 | 3;

/** A task or subtask as pages show it. Notes can be long, so only `TaskDetail` has them. Subtasks have no dates. */
export type Task = TaskDates & {
  id: string;
  listId: string;
  /** The task this is a subtask of, or `null`. */
  parentId: string | null;
  /** The board column it is in, or `null` for "No column". Subtasks are never in one. */
  columnId: string | null;
  title: string;
  priority: Priority;
  /** Sorts by byte, then by `id`. Clients read it to merge pages and never send one for a move (ADR 0010). */
  position: string;
  completedAt: Date | null;
  /** In no order that means something. The names are in the `tags` module. */
  tagIds: string[];
};

/** A task on a page of a list. Subtasks in the trash do not count. */
export type ListedTask = Task & { subtaskCount: number; completedSubtaskCount: number };

/** `parentTitle` is for the way back from a subtask to its task. */
export type TaskDetail = Task & { notes: string; parentTitle: string | null };

/** 1 to 500 characters after trimming. */
export const titleSchema = z.string().trim().refine(isTitle);

/** Plain text, kept exactly as typed. */
export const notesSchema = z.string().refine(isNotes);

export const prioritySchema = z.literal([0, 1, 2, 3]);
