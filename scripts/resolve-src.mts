// Lets a script that Node runs directly import the app's own code: `@/` means `src/`, and `.ts` may be left out, as
// everywhere in `src/`. Load it first: node --import ./scripts/resolve-src.mts scripts/<name>.mts
import { registerHooks } from "node:module";

const src = new URL("../src/", import.meta.url).href;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) return nextResolve(`${src}${specifier.slice(2)}.ts`, context);
    const isOwn = context.parentURL?.startsWith(src) && /^\.\.?\//.test(specifier);
    return nextResolve(isOwn ? `${specifier}.ts` : specifier, context);
  },
});
