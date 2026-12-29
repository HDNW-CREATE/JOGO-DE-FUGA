import { B } from "./balance.ts";
import type { Mundo } from "./mundo.ts";
import { DADOS_TRANSITO, FAIXAS, TRANSITO, faixaDe, limitar } from "./tipos.ts";

/** Veículo de trânsito em cena. */
export interface Carro {
  id: number;
  tipo: number;
  cor: number;
  s: number; x: number; v: number;
  as: number; ax: number;
  vPlano: number;
  faixa: number; // faixa de destino
  seta: number; // -1, 0, 1
  tSeta: number;
  freio: number;
  batido: number; // segundos restantes depois de levar uma batida
  giro: number; // velocidade do rodopio
  ang: number; // ângulo atual do rodopio
  balanco: number; // caminhão de carga: lado para onde balança
  tCaixa: number;
  caixas: number;
}

export function novoCarro(id: number, tipo: number, cor: number, s: number, faixa: number, v: number): Carro {
  const x = FAIXAS[faixa]!;
  return { id, tipo, cor, s, x, v, as: s, ax: x, vPlano: v, faixa, seta: 0, tSeta: 0, freio: 0, batido: 0, giro: 0, ang: 0, balanco: 0, tCaixa: B.obstaculos.caixa.aCada * 1.5, caixas: 0 };
}

const TRAVA: ReadonlySet<string> = new Set(["barreira", "setaObra", "cavalete", "tronco", "pedra", "bloqueio", "caixa", "cone", "buraco"]);

function faixaLivre(m: Mundo, t: Carro, f: number): boolean {
  if (f < 0 || f > 3) return false;
  const x = FAIXAS[f]!;
  const c = DADOS_TRANSITO[TRANSITO[t.tipo]!].c;
  for (const o of m.carros) if (o !== t && Math.abs(o.s - t.s) < (c + DADOS_TRANSITO[TRANSITO[o.tipo]!].c) / 2 + 7 && (o.faixa === f || Math.abs(o.x - x) < 1.8)) return false;
  let ok = true;
  m.cadaObstaculo(t.s - 4, t.s + 70, (o) => {
    if (ok && TRAVA.has(o.tipo) && Math.abs(o.x - x) < o.larg / 2 + 0.9) ok = false;
  });
  return ok;
}
export function mudarFaixa(t: Carro, f: number): void {
  if (f === t.faixa || t.tSeta > 0) return;
  t.seta = f > t.faixa ? 1 : -1;
  t.tSeta = B.transito.setaAntes;
  t.faixa = f;
}

export function passoTransito(m: Mundo, dt: number): void {
  const fug = m.fugitivo;
  const frente = fug ? fug.s : 0;
  let tras = frente;
  for (const v of m.veiculos) if (v.ativo && frente - v.s < 420) tras = Math.min(tras, v.s);

  // entra em cena
  const plano = m.pista.transito;
  while (m.proxTransito < plano.length && plano[m.proxTransito]!.s < frente + B.transito.adiante) {
    const p = plano[m.proxTransito++]!;
    const vizinhos = m.carros.filter((c) => Math.abs(c.s - p.s) < 34);
    const usadas = new Set(vizinhos.map((c) => c.faixa));
    if (usadas.size >= 2 && !usadas.has(p.faixa)) continue; // nunca três faixas ao mesmo tempo
    if (vizinhos.some((c) => c.faixa === p.faixa)) continue;
    m.carros.push(novoCarro(p.id, p.tipo, p.cor, p.s, p.faixa, p.v));
  }

  for (let i = m.carros.length - 1; i >= 0; i--) {
    const t = m.carros[i]!;
    if (t.s < tras - B.transito.atras || t.s > frente + 900) {
      m.carros.splice(i, 1);
      continue;
    }
    moverCarro(m, t, dt);
  }
}

/** Um passo de um veículo. O cliente online usa a mesma função para prever o trânsito. */
export function moverCarro(m: Mundo, t: Carro, dt: number): void {
  t.as = t.s;
  t.ax = t.x;
  const D = DADOS_TRANSITO[TRANSITO[t.tipo]!];
  if (t.batido > 0) {
    t.batido = Math.max(0.001, t.batido - dt);
    t.v *= Math.exp(-0.75 * dt);
    t.ang += t.giro * dt * limitar(t.v / 12, 0, 1);
    t.x += limitar((t.giro > 0 ? -1 : 1) * 2.4 * dt * limitar(t.v / 10, 0, 1), -0.2, 0.2);
    t.x = limitar(t.x, -9.2, 9.2);
    t.s += t.v * dt;
    t.freio = 1;
    return;
  }
  let alvoV = t.vPlano;
  t.freio = 0;
  if (!m.op.previsao) {
    // veículo da frente
    for (const o of m.carros) {
      if (o === t) continue;
      const d = o.s - t.s;
      if (d > 0 && d < 30 && Math.abs(o.x - t.x) < 1.9) {
        const vao = d - (D.c + DADOS_TRANSITO[TRANSITO[o.tipo]!].c) / 2;
        if (vao < 14) alvoV = Math.min(alvoV, o.batido > 0 ? 6 : o.v - (vao < 6 ? 4 : 0));
      }
    }
    // obstáculo na faixa
    let trava = 999;
    const x = FAIXAS[t.faixa]!;
    m.cadaObstaculo(t.s + 2, t.s + 95, (o) => {
      if (TRAVA.has(o.tipo) && Math.abs(o.x - x) < o.larg / 2 + D.l / 2 - 0.1) trava = Math.min(trava, o.s - t.s);
    });
    if (trava < 95) {
      const op = [t.faixa - 1, t.faixa + 1, t.faixa - 2, t.faixa + 2].find((f) => faixaLivre(m, t, f));
      if (op !== undefined) mudarFaixa(t, t.faixa + Math.sign(op - t.faixa));
      else if (trava < 34) alvoV = Math.min(alvoV, trava < 12 ? 9 : 14);
    }
    // corredor do semáforo operacional
    const f = m.fugitivo;
    if (m.corredor.t > 0 && f && t.s > f.s + 10 && t.s < f.s + 330) {
      const livre = m.corredor.livre;
      if (t.faixa === livre || t.faixa === livre + 1) mudarFaixa(t, livre === 0 ? 2 + (t.id % 2) : livre === 2 ? t.id % 2 : t.id % 2 ? 0 : 3);
      alvoV = Math.min(alvoV, 20);
    } else {
      // sirene pede passagem
      for (const v of m.veiculos) {
        if (v.fug || !v.sirene || !v.vivo) continue;
        const d = t.s - v.s;
        if (d > 6 && d < B.viatura.sireneAlcance && Math.abs(FAIXAS[t.faixa]! - v.x) < 2.2) {
          const lado = t.faixa >= 2 ? 1 : -1;
          const op = [t.faixa + lado, t.faixa - lado].find((g) => faixaLivre(m, t, g));
          if (op !== undefined) mudarFaixa(t, op);
        }
      }
    }
    // nunca formar parede de três faixas
    let faixas = 1 << faixaDe(t.x), maior = t.id;
    for (const o of m.carros) if (o !== t && o.batido <= 0 && Math.abs(o.s - t.s) < 13) {
      faixas |= 1 << faixaDe(o.x);
      maior = Math.max(maior, o.id);
    }
    const n = (faixas & 1) + ((faixas >> 1) & 1) + ((faixas >> 2) & 1) + ((faixas >> 3) & 1);
    if (n >= 3 && maior === t.id) alvoV *= 0.72;
    // caminhão de carga derruba caixas
    if (TRANSITO[t.tipo] === "carga" && t.caixas < 5) {
      let perto = false;
      for (const v of m.veiculos) if (v.vivo && t.s - v.s > 22 && t.s - v.s < 150) perto = true;
      if (perto) {
        t.tCaixa -= dt;
        const lado = (t.id + t.caixas) % 2 ? 1 : -1;
        t.balanco = t.tCaixa < 1.1 ? lado : 0;
        if (t.tCaixa <= 0) {
          t.tCaixa = B.obstaculos.caixa.aCada;
          t.caixas++;
          m.criarDinamico("caixa", t.s - 6.2, limitar(t.x + lado * 1.2, -6.4, 6.4), 16, 0.25, -1, t.caixas % 2);
          m.evento("caixaCaiu", -1, t.id, lado, t.s - 6, t.x + lado);
        }
      } else t.balanco = 0;
    }
  }
  if (t.v > alvoV + 0.3) {
    t.v = Math.max(alvoV, t.v - 9 * dt);
    t.freio = 1;
  } else t.v = Math.min(alvoV, t.v + 3 * dt);
  // troca de faixa com seta
  const destino = FAIXAS[t.faixa]!;
  if (t.tSeta > 0) t.tSeta -= dt;
  else if (Math.abs(destino - t.x) > 0.03) t.x += limitar(destino - t.x, -B.transito.trocaDeFaixa * dt, B.transito.trocaDeFaixa * dt);
  else t.seta = 0;
  t.s += t.v * dt;
}
