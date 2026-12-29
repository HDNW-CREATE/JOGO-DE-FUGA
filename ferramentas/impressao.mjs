// "Impressão digital" do código. Serve para o iniciar saber se a versão montada ainda é a do código atual.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ONDE = ["pacotes/regras/src", "apps/servidor/src", "apps/cliente/src", "apps/cliente/public", "apps/cliente/index.html", "apps/cliente/vite.config.ts", "ferramentas/montar-servidor.mjs", "package-lock.json"];
const ARQUIVO = join(RAIZ, "apps/servidor/dist/codigo.txt");

function andar(p, lista) {
  if (!existsSync(p)) return;
  if (statSync(p).isDirectory()) for (const f of readdirSync(p).sort()) andar(join(p, f), lista);
  else lista.push(p);
}
export function calcular() {
  const h = createHash("sha256"), lista = [];
  for (const o of ONDE) andar(join(RAIZ, o), lista);
  for (const p of lista) {
    h.update(relative(RAIZ, p).replaceAll("\\", "/"));
    // o Windows pode trocar o fim de linha dos textos: isso não conta como mudança
    const b = readFileSync(p);
    h.update(/\.(webp|png|ico|woff2)$/.test(p) ? b : b.toString("utf8").replaceAll("\r\n", "\n"));
  }
  return h.digest("hex").slice(0, 24);
}
export const guardada = () => (existsSync(ARQUIVO) ? readFileSync(ARQUIVO, "utf8").trim() : "");
export function guardar() {
  mkdirSync(dirname(ARQUIVO), { recursive: true });
  writeFileSync(ARQUIVO, calcular() + "\n");
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) guardar();
