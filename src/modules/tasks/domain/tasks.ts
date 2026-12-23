import { z } from "zod";

/** 0 none, 1 low, 2 medium, 3 high. */
export type Priority = 0 | 1 | 2 | 3;

/** A task or subtask as pages show it. Notes can be long, so only `TaskDetail` has them. */
export type Task = {
  id: string;
  listId: string;
  /** The task this is a subtask of, or `null`. */
  parentId: string | null;
  title: string;
  priority: Priority;
  /** Sorts by byte, then by `id`. Clients read it to merge pages and never send one for a move (ADR 0010). */
  position: string;
  completedAt: Date | null;
};

/** A task on a page of a list. Subtasks in the trash do not count. */
export type ListedTask = Task & { subtaskCount: number; completedSubtaskCount: number };

/** `parentTitle` is for the way back from a subtask to its task. */
export type TaskDetail = Task & { notes: string; parentTitle: string | null };

// Postgres cannot store the NUL character.
const withoutNul = (value: string) => !value.includes("\0");

/** 1 to 500 characters after trimming. */
export const titleSchema = z.string().trim().min(1).max(500).refine(withoutNul);

/** Plain text, kept exactly as typed. */
export const notesSchema = z.string().max(20_000).refine(withoutNul);

export const prioritySchema = z.literal([0, 1, 2, 3]);
