import { Suspense } from "react";
import { Frame } from "../../trial-frame/frame";
export default function Page() { return <Suspense><Frame from="server" /></Suspense>; }
