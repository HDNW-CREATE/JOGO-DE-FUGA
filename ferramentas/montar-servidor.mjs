// Junta o servidor em um arquivo só, com todas as bibliotecas dentro. Assim ele roda só com o Node.
import { build } from "esbuild";
import { cpSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dest = resolve(raiz, "apps/servidor/dist");
await build({
  entryPoints: [resolve(raiz, "apps/servidor/src/principal.ts")],
  outfile: resolve(dest, "servidor.mjs"),
  bundle: true, platform: "node", format: "esm", target: "node22", minify: false, legalComments: "none", logLevel: "warning",
  external: ["better-sqlite3", "bufferutil", "utf-8-validate", "msgpackr-extract"],
  banner: { js: "import { createRequire as __cr } from 'node:module'; import { fileURLToPath as __fp } from 'node:url'; import { dirname as __dn } from 'node:path'; const require = __cr(import.meta.url); const __filename = __fp(import.meta.url); const __dirname = __dn(__filename);" },
});
mkdirSync(resolve(dest, "banco"), { recursive: true });
cpSync(resolve(raiz, "apps/servidor/src/banco/esquema.sql"), resolve(dest, "banco/esquema.sql"));
console.log("Servidor montado em apps/servidor/dist/servidor.mjs");
