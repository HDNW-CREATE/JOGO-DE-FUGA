/**
 * Servidor usado só nos testes: é o servidor de verdade, com uma porta extra (PORT + 1000)
 * que leva o fugitivo para perto da divisa. Assim dá para testar o fim da partida sem correr 14 km.
 */
import { createServer } from "node:http";
import { matchMaker } from "@colyseus/core";
import type { Mundo } from "../../pacotes/regras/src/index.ts";

await import("../../apps/servidor/src/principal.ts");
const porta = Number(process.env.PORT ?? 3000) + 1000;
createServer((q, r) => {
  const u = new URL(q.url ?? "/", "http://x");
  const salas = [...((matchMaker as unknown as { rooms?: Map<string, unknown> }).rooms?.values() ?? [])];
  const id = u.searchParams.get("sala") ?? "";
  const sala = (matchMaker.getLocalRoomById(id) ?? salas[0]) as unknown as { mundo?: Mundo } | undefined;
  const m = sala?.mundo;
  if (u.pathname === "/divisa" && m?.fugitivo) m.fugitivo.s = m.fugitivo.as = m.pista.comprimento - Number(u.searchParams.get("m") ?? 120);
  if (u.pathname === "/cerco" && m) m.cerco = 99;
  r.setHeader("content-type", "application/json");
  r.end(JSON.stringify({ ok: !!m, s: m?.fugitivo?.s, fim: m?.fim, veiculos: m?.veiculos.map((v) => ({ id: v.id, lado: v.lado, robo: v.robo, s: v.s, v: v.v })) }));
}).listen(porta, "127.0.0.1");
