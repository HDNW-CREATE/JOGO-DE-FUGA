import { expect, it } from "vitest";
import { Pista, provarPassagem } from "../pacotes/regras/src/index.ts";

it("1.000 pistas geradas têm sempre passagem livre", () => {
  const ruins: string[] = [];
  for (let i = 1; i <= 1000; i++) {
    const r = provarPassagem(new Pista(i * 7919));
    if (!r.ok) ruins.push(`semente ${i * 7919}: ${r.motivo}`);
  }
  expect(ruins).toEqual([]);
}, 60000);
it("a mesma semente gera a mesma pista", () => {
  const a = new Pista(77), b = new Pista(77);
  expect(a.obstaculos).toEqual(b.obstaculos);
  expect(a.itens).toEqual(b.itens);
});
it("os primeiros 600 m são leves", () => {
  for (let i = 1; i < 60; i++) expect(new Pista(i * 31).obstaculos.filter((o) => o.s < 600 && ["barreira", "tronco", "pedra", "setaObra"].includes(o.tipo))).toEqual([]);
});
