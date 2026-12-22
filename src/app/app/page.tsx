import Link from "next/link";
import { Suspense } from "react";
import { requireSession } from "@/modules/auth/service/session";

export default function AppPage() {
  return (
    <Suspense fallback={null}>
      <ProtectedHome />
    </Suspense>
  );
}

async function ProtectedHome() {
  await requireSession();
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-6 sm:p-8 dark:border-zinc-800 dark:bg-zinc-900">
      <h1 className="text-xl font-semibold tracking-tight">Welcome to Daybook</h1>
      <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
        You are signed in. Your lists, tasks, and schedule will appear here next.
      </p>
      <Link
        href="/app/settings"
        className="mt-5 inline-flex items-center text-sm font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100"
      >
        Manage time zone and week start
      </Link>
    </div>
  );
}
