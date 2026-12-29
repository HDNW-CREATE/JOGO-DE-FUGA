import { existsSync, readFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import express from "express";
import { abrirBanco } from "./banco/banco.ts";
import { SalaCorrida } from "./sala.ts";

const AQUI = dirname(fileURLToPath(import.meta.url));
/** Sobe pastas até achar a raiz do projeto (onde fica configuracao.json). */
function acharRaiz(): string {
  let d = AQUI;
  for (let i = 0; i < 6; i++) {
    if (existsSync(resolve(d, "configuracao.json"))) return d;
    d = dirname(d);
  }
  return process.cwd();
}
const RAIZ = acharRaiz();
const PORTA = Number(process.env.PORT ?? 3000);
const SITE = process.env.SITE ?? resolve(RAIZ, "apps/cliente/dist");

export function enderecosLocais(porta: number): string[] {
  const out: string[] = [];
  for (const l of Object.values(networkInterfaces())) for (const i of l ?? []) if (i.family === "IPv4" && !i.internal) out.push(`http://${i.address}:${porta}`);
  // redes caseiras primeiro
  return out.sort((a, b) => Number(/\/\/192\.168\./.test(b)) - Number(/\/\/192\.168\./.test(a)));
}

const banco = await abrirBanco(process.env.BANCO ?? resolve(RAIZ, "dados/fuga.db"));
SalaCorrida.banco = banco;

const servidor = new Server({
  greet: false,
  transport: new WebSocketTransport({ maxPayload: 4096, pingInterval: 4000, pingMaxRetries: 3 }),
  express: (app) => {
    app.disable("x-powered-by");
    app.use((_q, r, n) => {
      r.setHeader("X-Content-Type-Options", "nosniff");
      r.setHeader("Referrer-Policy", "no-referrer");
      n();
    });
    app.get("/api/saude", (_q, r) => void r.json({ ok: true, banco: banco.tipo }));
    app.get("/api/endereco", (_q, r) => void r.json({ enderecos: enderecosLocais(PORTA) }));
    app.get("/api/ranking", (q, r) => {
      const lado = q.query.lado === "policia" ? "policia" : "fugitivo";
      r.setHeader("Cache-Control", "no-store");
      r.json({ lado, lista: banco.ranking(lado) });
    });
    app.get("/configuracao.json", (_q, r) => {
      r.setHeader("Cache-Control", "no-store");
      r.type("json").send(readFileSync(resolve(RAIZ, "configuracao.json"), "utf8"));
    });
    app.use(express.static(SITE, { index: "index.html", setHeaders: (r, f) => r.setHeader("Cache-Control", /[\\/]assets[\\/]/.test(f) ? "public, max-age=31536000, immutable" : "no-cache") }));
  },
});
servidor.define("corrida", SalaCorrida).filterBy(["modo", "privada"]);
if (process.env.LATENCIA) servidor.simulateLatency(Number(process.env.LATENCIA));

try {
  await servidor.listen(PORTA);
} catch (e) {
  const c = (e as { code?: string }).code;
  console.error(c === "EADDRINUSE" ? `\nA porta ${PORTA} já está em uso. Feche a outra janela do jogo ou use outra porta (veja o LEIA-ME).` : e);
  process.exit(1);
}
const nome = (JSON.parse(readFileSync(resolve(RAIZ, "configuracao.json"), "utf8")) as { nome: string }).nome;
const linhas = ["", `  ${nome} está no ar!`, "", `  Neste computador:    http://localhost:${PORTA}`];
for (const e of enderecosLocais(PORTA)) linhas.push(`  No celular (Wi-Fi):  ${e}`);
linhas.push("", "  Deixe esta janela aberta enquanto joga. Para parar, aperte Ctrl + C.", "");
console.log(linhas.join("\n"));
process.send?.("pronto");
