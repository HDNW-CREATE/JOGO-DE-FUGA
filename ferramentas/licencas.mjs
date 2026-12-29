// Junta os textos de licença das bibliotecas que vão dentro do jogo montado. Uso: node ferramentas/licencas.mjs
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { RAIZ } from "./impressao.mjs";

const trava = JSON.parse(readFileSync(join(RAIZ, "package-lock.json"), "utf8")).packages;
const grupos = new Map();
for (const [k, v] of Object.entries(trava)) {
  if (!k.includes("node_modules/") || v.link || v.dev || v.devOptional || v.optional) continue;
  const p = join(RAIZ, k);
  if (!existsSync(p)) continue;
  const f = readdirSync(p).find((n) => /^(licen[cs]e|copying)/i.test(n));
  const texto = f ? readFileSync(join(p, f), "utf8").replaceAll("\r\n", "\n").trim() : `Licença: ${v.license ?? "ver o pacote"}`;
  const nome = `${k.replace(/.*node_modules\//, "")} ${v.version} (${v.license ?? "?"})`;
  grupos.set(texto, [...(grupos.get(texto) ?? []), nome]);
}
const saida = ["Licenças das bibliotecas de código aberto usadas em Fuga na Serra.", "Gerado por ferramentas/licencas.mjs", ""];
for (const [t, n] of [...grupos].sort((a, b) => a[1][0].localeCompare(b[1][0]))) saida.push("=".repeat(80), ...n.sort(), "-".repeat(80), t, "");
writeFileSync(join(RAIZ, "LICENCAS-DE-TERCEIROS.txt"), saida.join("\n"));
console.log(`${[...grupos.values()].flat().length} bibliotecas em LICENCAS-DE-TERCEIROS.txt`);
