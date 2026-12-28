import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";

/**
 * The app at another port, where `/sw.js` can become that of a next build: no test can change the file of a service worker on its way to the
 * browser. Cookies do not depend on the port, so a signed-in user is signed in there too.
 */
export async function appWithUpdates(): Promise<{ origin: string; release: (build: string) => void; close: () => Promise<void> }> {
  let nextBuild: string | null = null;
  const server: Server = createServer((asked, answer) => {
    const toApp = request({ host: "localhost", port: 3000, path: asked.url, method: asked.method, headers: { ...asked.headers, "accept-encoding": "identity" } }, (fromApp) => {
      if (asked.url === "/frame" && nextBuild) {
        // So that the next build takes a while to install.
        setTimeout(() => fromApp.pipe(answer.writeHead(200, fromApp.headers)), 2_000);
        return;
      }
      if (asked.url !== "/sw.js" || !nextBuild) {
        answer.writeHead(fromApp.statusCode ?? 502, fromApp.headers);
        fromApp.pipe(answer);
        return;
      }
      let text = "";
      fromApp.setEncoding("utf8").on("data", (part: string) => (text += part));
      fromApp.on("end", () => {
        answer.writeHead(200, { "content-type": "text/javascript", "cache-control": "no-cache" });
        answer.end(text.replace(/const BUILD = "[^"]+"/, `const BUILD = "${nextBuild}"`));
      });
    });
    toApp.on("error", () => answer.destroy());
    asked.pipe(toApp);
  });
  await new Promise<void>((resolve) => server.listen(0, "localhost", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    origin: `http://localhost:${port}`,
    release: (build) => (nextBuild = build),
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
