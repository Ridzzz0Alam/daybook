import { z } from "zod";

/** The version of `contracts/` that the server speaks. */
export const CONTRACTS_VERSION = "0.8.2";

const seriesOf = (version: string) => /^(\d+\.\d+)\.\d+$/.exec(version)?.[1];

/** While the version starts with 0, the second number changes when apps have to change. */
export const isSupportedVersion = (version: string | null): boolean =>
  version !== null && seriesOf(version) === seriesOf(CONTRACTS_VERSION);

export const MOST_CHANGES = 100;
export const MOST_BYTES = 1_000_000;

export const ENTITIES = ["folder", "list", "column", "tag", "task", "noteVersion"] as const;

export type SyncedEntity = (typeof ENTITIES)[number];

const fieldsSchema = z.object({
  id: z.uuidv7(),
  hlc: z.string(),
  entity: z.enum(ENTITIES),
  entityId: z.uuidv7(),
  fields: z.record(z.string(), z.unknown()),
  basedOn: z.string().nullable().default(null),
});

const actionSchema = z.object({
  id: z.uuidv7(),
  hlc: z.string(),
  action: z.string(),
  input: z.record(z.string(), z.unknown()),
});

export type FieldsPushed = z.infer<typeof fieldsSchema>;
export type ActionPushed = z.infer<typeof actionSchema>;
export type Pushed = FieldsPushed | ActionPushed;

/** What a change says, or `null` if it is not one. It then still gets its answer, so it is only its id that must be right. */
export const parseChange = (change: unknown): Pushed | null =>
  z.union([fieldsSchema, actionSchema]).safeParse(change).data ?? null;

export const pushSchema = z.object({
  userId: z.uuid(),
  deviceId: z.string(),
  changes: z.array(z.looseObject({ id: z.uuidv7() })).max(MOST_CHANGES),
});
