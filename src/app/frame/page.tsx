import { notFound } from "next/navigation";
import { isDeviceCopyEnabled } from "@/lib/device-copy";
import { Frame } from "./frame";

/**
 * What the service worker shows at every address under `/app` when the server cannot be reached (ADR 0017). It is made once with the build and
 * has no data of anybody. Its own address does not begin with `/app`, because those need a session.
 */
export default function FramePage() {
  if (!isDeviceCopyEnabled()) notFound();
  return <Frame />;
}
