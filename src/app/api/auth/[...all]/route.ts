import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/modules/auth/service/session";

export const { GET, POST } = toNextJsHandler((request) => getAuth().handler(request));
