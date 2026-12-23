import { z } from "zod";
import { isTagName, withoutHash } from "./tag-name";

export type Tag = { id: string; name: string };

/** The name of a tag, without the `#`. */
export const tagNameSchema = z.string().transform(withoutHash).refine(isTagName);
