import { createAuthClient } from "better-auth/react";

/** Browser auth client; it calls `/api/auth/*` on the page's own origin. */
export const authClient = createAuthClient();
