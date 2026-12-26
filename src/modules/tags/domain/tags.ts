import { z } from "zod";
import { isTagName, withoutHash } from "./tag-name";

export type Tag = { id: string; name: string };

/** The name of a tag, without the `#`. */
export const tagNameSchema = z.string().transform(withoutHash).refine(isTagName);

/** What a change can say about a tag, for the server and the device. */
export const tagFieldsSchema = z.strictObject({ name: tagNameSchema }).partial();
