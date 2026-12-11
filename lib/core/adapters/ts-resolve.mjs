// Test-only resolver for plain Node. The adapters import each other without file extensions (the
// form the Next.js build expects), and Node's ESM loader needs the ".ts" spelled out. This hook adds it.
//   node --import ./lib/core/adapters/ts-resolve.mjs --test lib/core/adapters/adapters.test.ts
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (!/^\.{1,2}\//.test(specifier) || /\.[cm]?[jt]sx?$/.test(specifier)) throw error;
      return nextResolve(`${specifier}.ts`, context);
    }
  },
});
