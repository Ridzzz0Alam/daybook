import { redirect } from "next/navigation";
import { Suspense } from "react";
import { isDeviceCopyEnabled } from "@/lib/device-copy";
import { getSession } from "@/modules/auth/service/session";
import { FinishSignOut } from "./app/sync/account/finish-sign-out";
import { SignInButton } from "./sign-in-button";
import { signInErrorMessage } from "./sign-in-error";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-zinc-950">
      <div className="w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-8 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
          Daybook
        </h1>
        <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
          Your tasks, calendar, and daily focus in one place.
        </p>
        <Suspense fallback={<div className="mt-6 h-11" aria-hidden="true" />}>
          <SignInArea searchParams={searchParams} />
        </Suspense>
        <p className="mt-4 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
          Sign in with your Google account. No password to manage.
        </p>
      </div>
    </main>
  );
}

async function SignInArea({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const session = await getSession();
  if (session) redirect("/app");
  const params = await searchParams;
  return (
    <>
      {isDeviceCopyEnabled() ? <FinishSignOut /> : null}
      <SignInButton serverError={signInErrorMessage(params.error)} hasDeviceCopy={isDeviceCopyEnabled()} />
    </>
  );
}
