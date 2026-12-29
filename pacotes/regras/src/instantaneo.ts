import type { Dinamico, Mundo } from "./mundo.ts";
import { TAMANHO } from "./pista.ts";
import type { Carro } from "./transito.ts";
import { OBST, type Evento, type Fim } from "./tipos.ts";
import { codificarVeiculo } from "./veiculo.ts";

/** Fotografia do mundo que o servidor envia 20 vezes por segundo. */
export interface Instantaneo {
  k: number; // passo do servidor
  t: number; // tempo de partida
  ve: number[][]; // veículos
  me: [number, number, number, number][]; // id, lado (1 = fugitivo), robô, reforço
  tr: number[][]; // trânsito perto dos jogadores
  di: number[][]; // objetos criados durante a partida
  c: number; // cerco
  l: number; // tempo parado
  h: [number, number]; // helicóptero: tempo e escondido
  d: [number, number]; // drone: tempo e item
  co: [number, number]; // corredor: tempo e faixa livre
  pe: number[]; // pedras: id, tempo, id, tempo...
  rm: number[]; // obstáculos que sumiram desde a última
  it: number[]; // itens que sumiram desde a última
  fi: number[]; // fichas que sumiram desde a última
  of: string[]; // oficinas já usadas
  ev: Evento[];
  ack: number[]; // id, último comando recebido...
  f: Fim | null;
}

const r = (v: number, e: number): number => Math.round(v * e);

export function codificarCarro(t: Carro): number[] {
  return [t.id, t.tipo, t.cor, r(t.s, 100), r(t.x, 100), r(t.v, 100), r(t.vPlano, 100), t.faixa, t.seta, r(t.tSeta, 100), t.freio, r(t.batido, 100), r(t.giro, 100), r(t.ang, 100), t.balanco];
}
export function aplicarCarro(t: Carro, d: readonly number[]): void {
  t.id = d[0]!; t.tipo = d[1]!; t.cor = d[2]!; t.s = d[3]! / 100; t.x = d[4]! / 100; t.v = d[5]! / 100; t.vPlano = d[6]! / 100;
  t.faixa = d[7]!; t.seta = d[8]!; t.tSeta = d[9]! / 100; t.freio = d[10]!; t.batido = d[11]! / 100; t.giro = d[12]! / 100; t.ang = d[13]! / 100; t.balanco = d[14]!;
}

export function fotografar(
  m: Mundo, eventos: Evento[], novos: { rm: number[]; it: number[]; fi: number[] }, ack: number[],
): Instantaneo {
  let s0 = Infinity, s1 = -Infinity;
  for (const v of m.veiculos) if (v.ativo) {
    s0 = Math.min(s0, v.s);
    s1 = Math.max(s1, v.s);
  }
  const pe: number[] = [];
  for (const [id, t] of m.pedras) if (m.tempo - t < 12) pe.push(id, r(t, 100));
  return {
    k: m.tick, t: r(m.tempo, 1000),
    ve: m.veiculos.map(codificarVeiculo),
    me: m.veiculos.map((v) => [v.id, v.fug ? 1 : 0, m.cerebros.has(v.id) ? 1 : 0, v.reforco ? 1 : 0]),
    tr: m.carros.filter((t) => t.s > s0 - 90 && t.s < s1 + 400).map(codificarCarro),
    di: m.dinamicos.map((d) => [d.id, OBST.indexOf(d.tipo), r(d.s, 100), r(d.x, 100), d.dado, r(d.vida, 100), r(d.espera, 100), d.dono]),
    c: r(m.cerco, 10), l: r(m.tLento, 100), h: [r(m.heli, 100), m.heliEscondido], d: [r(m.drone.t, 100), m.drone.item], co: [r(m.corredor.t, 100), m.corredor.livre],
    pe, rm: novos.rm, it: novos.it, fi: novos.fi, of: [...m.oficinasUsadas], ev: eventos, ack, f: m.fim,
  };
}

/** Aplica no mundo do cliente tudo que não é carro de jogador nem trânsito. */
export function aplicarAmbiente(m: Mundo, f: Instantaneo): void {
  m.tick = f.k;
  m.tempo = f.t / 1000;
  m.cerco = f.c / 10;
  m.tLento = f.l / 100;
  m.heli = f.h[0] / 100;
  m.heliEscondido = f.h[1];
  m.drone.t = f.d[0] / 100;
  m.drone.item = f.d[1];
  m.corredor.t = f.co[0] / 100;
  m.corredor.livre = f.co[1];
  for (const id of f.rm) m.removidos.add(id);
  for (const id of f.it) m.itensPegos.add(id);
  for (const id of f.fi) m.fichasPegas.add(id);
  for (const o of f.of) m.oficinasUsadas.add(o);
  for (let i = 0; i < f.pe.length; i += 2) if (!m.pedras.has(f.pe[i]!)) m.pedras.set(f.pe[i]!, f.pe[i + 1]! / 100);
  m.dinamicos = f.di.map((d): Dinamico => {
    const tipo = OBST[d[1]!]!;
    return { id: d[0]!, tipo, s: d[2]! / 100, x: d[3]! / 100, dado: d[4]!, vida: d[5]! / 100, espera: d[6]! / 100, dono: d[7]!, larg: TAMANHO[tipo][0], comp: TAMANHO[tipo][1] };
  });
  m.fim = f.f;
}
