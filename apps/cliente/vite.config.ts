import { cpSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, "../..");

/** Lista o tamanho de cada imagem, para a barra de carregamento mostrar o progresso real. */
function tamanhos(): Plugin {
  const ID = "virtual:tamanhos";
  return {
    name: "tamanhos",
    resolveId: (id) => (id === ID ? "\0" + ID : null),
    load(id) {
      if (id !== "\0" + ID) return null;
      const r: Record<string, number> = {};
      const andar = (d: string): void => {
        for (const f of readdirSync(d)) {
          const p = join(d, f);
          if (statSync(p).isDirectory()) andar(p);
          else r[relative(join(aqui, "public"), p).replaceAll("\\", "/")] = statSync(p).size;
        }
      };
      andar(join(aqui, "public"));
      return `export default ${JSON.stringify(r)}`;
    },
  };
}
/** configuracao.json fica na raiz do projeto, para ser fácil de achar e mudar. */
function configuracao(): Plugin {
  return {
    name: "configuracao",
    configureServer(s) {
      s.middlewares.use("/configuracao.json", (_q, r) => {
        r.setHeader("content-type", "application/json");
        r.end(readFileSync(join(raiz, "configuracao.json")));
      });
    },
    closeBundle() {
      cpSync(join(raiz, "configuracao.json"), join(aqui, "dist/configuracao.json"));
    },
  };
}

export default defineConfig({
  root: aqui,
  base: "./",
  plugins: [tamanhos(), configuracao()],
  build: { outDir: "dist", emptyOutDir: true, target: "es2022", chunkSizeWarningLimit: 1600, assetsInlineLimit: 0 },
  server: { port: 5173, host: true, proxy: { "/api": "http://localhost:3000", "/matchmake": "http://localhost:3000" } },
});
