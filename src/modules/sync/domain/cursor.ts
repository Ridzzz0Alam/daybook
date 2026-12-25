/** The last row of a page: its number, and its kind and id because one transaction gives the same number to all its rows. */
export type Position = { seq: number; entity: string; id: string };

const PATTERN = /^1:(\d{1,15}):([a-zA-Z]+):([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;

/** The 1 is for the way it is written. Another one makes every device start again. */
export const writeCursor = ({ seq, entity, id }: Position): string => `1:${seq}:${entity}:${id}`;

export function readCursor(text: string): Position | null {
  const [, seq, entity, id] = PATTERN.exec(text) ?? [];
  return seq && entity && id ? { seq: Number(seq), entity, id } : null;
}
