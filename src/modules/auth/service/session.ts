import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { getAuthEnv } from "@/lib/env";
import { createAuth, type Auth } from "./auth";
import { deploymentOptions } from "./auth-options";

export type SignedIn = { userId: string };

let cachedAuth: Auth | undefined;

/**
 * The app's auth instance, built on first use like `getDb()`, so importing this module (for example during
 * `next build`) needs no sign-in variables.
 */
export function getAuth(): Auth {
  if (!cachedAuth) {
    const env = getAuthEnv();
    cachedAuth = createAuth({
      db: getDb(),
      secret: env.BETTER_AUTH_SECRET,
      ...deploymentOptions(env),
      google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET },
    });
  }
  return cachedAuth;
}

/** Reads the session from the request's cookie; an expired or deleted session reads as signed out. */
export async function getSession(): Promise<SignedIn | null> {
  // Read first: `next build` stops prerendering here, before getAuth() needs the sign-in variables.
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  return session ? { userId: session.user.id } : null;
}

/** For signed-in pages and server actions: the signed-in user, or a redirect to the signed-out landing. */
export async function requireSession(): Promise<SignedIn> {
  const session = await getSession();
  if (!session) redirect("/");
  return session;
}
