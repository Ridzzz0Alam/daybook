import { AppLink } from "../../shell/app-link";
import { focusRing } from "../../shell/styles";

export default function ListNotFound() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
      <h1 className="text-xl font-semibold tracking-tight">This list is no longer available.</h1>
      <AppLink href="/app" className={`mt-4 inline-flex text-sm font-medium underline underline-offset-4 ${focusRing}`}>
        Go to your Inbox
      </AppLink>
    </div>
  );
}
