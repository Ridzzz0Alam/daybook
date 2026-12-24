import type { z } from "zod";

/**
 * Why a service function did nothing. `not_found` is also the answer for another user's id, so nobody can find out
 * which ids exist. `fields` names the parts of the input that were wrong.
 */
export type ServiceFailure =
  | { ok: false; error: "invalid"; fields: string[] }
  | { ok: false; error: "not_found" };

export type ServiceResult<Data extends object = object> = ({ ok: true } & Data) | ServiceFailure;

export const notFound: ServiceFailure = { ok: false, error: "not_found" };

/** Something changed since, so an "Undo" no longer applies. Only for the functions that name it. */
export type OutOfDate = { ok: false; error: "out_of_date" };

export const outOfDate: OutOfDate = { ok: false, error: "out_of_date" };

export function invalidInput(error: z.ZodError): ServiceFailure {
  const fields = new Set(error.issues.map((issue) => String(issue.path[0] ?? "input")));
  return { ok: false, error: "invalid", fields: [...fields] };
}
