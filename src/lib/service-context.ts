import type { Db } from "@/lib/db/client";

/** Lets sync run a service inside its own transaction, and at the moment when the user did it. */
export type ServiceContext = { db?: Db; now?: Date };
