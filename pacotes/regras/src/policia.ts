import { B } from "./balance.ts";
import type { Mundo } from "./mundo.ts";
import { TAMANHO, temPassagem } from "./pista.ts";
import { novoCarro } from "./transito.ts";
import { FAIXAS, FUNCOES, TRANSITO, faixaDe, type Obstaculo, type TipoObst } from "./tipos.ts";
import type { Veiculo } from "./veiculo.ts";

export const custo = (f: number): number => B.funcoes[FUNCOES[f]!].energia;
export const recarga = (f: number): number => B.funcoes[FUNCOES[f]!].recarga;

const ficticio = (tipo: TipoObst, s: number, x: number): Obstaculo => ({ id: -1, tipo, s, x, larg: TAMANHO[tipo][0], comp: TAMANHO[tipo][1], dado: 0 });

/** Lugar proibido para colocar armadilhas: oficina, atalho e perto demais da divisa. */
function lugarBom(m: Mundo, s: number): boolean {
  if (s > m.pista.comprimento - 60) return false;
  if (!m.pista.visivel(s, 150)) return false;
  for (const z of m.pista.zonas) if ((z.tipo === "oficina" || z.tipo === "obras") && s > z.s0 - 25 && s < z.s1 + 25) return false;
  return true;
}
/** O servidor só aceita a armadilha se sobrar um vão de 3,5 m e tempo de desviar. */
function cabe(m: Mundo, novos: Obstaculo[], s: number): boolean {
  if (!lugarBom(m, s)) return false;
  const todos = [...m.dinamicos.filter((d) => d.tipo !== "caixa"), ...novos];
  return temPassagem(m.pista, todos, s - 42, s + 42);
}

export type Negado = 0 | 1 | 2 | 3 | 4; // 0 ok, 1 energia, 2 recarga, 3 fora de alcance, 4 sem passagem

/** Pode usar agora? (sem gastar nada) */
export function podeUsar(m: Mundo, v: Veiculo, i: number): Negado {
  const f = v.funcoes()[i]!;
  if (v.recargas()[i]! > 0 || v.tSemPoder > 0 || v.tRodopio > 0) return 2;
  if (v.energia < custo(f)) return 1;
  const fug = m.fugitivo;
  if (!fug?.vivo) return 3;
  const ds = fug.s - v.s, dx = Math.abs(m.xVisto(v.id) - v.x);
  switch (FUNCOES[f]) {
    case "toque": {
      const T = B.funcoes.toque;
      return ds > -2 && ds < T.distancia && dx < T.lateral ? 0 : 3;
    }
    case "pulso":
      return Math.abs(ds) < B.funcoes.pulso.alcance ? 0 : 3;
    case "gancho":
      return Math.abs(ds) < B.funcoes.gancho.alcance && dx < 4.5 ? 0 : 3;
    case "helicoptero":
      return m.heli > 0 ? 3 : 0;
    case "semaforo":
      return m.corredor.t > 0 ? 3 : 0;
    case "drone":
      return m.drone.t > 0 || proximoItem(m, fug) < 0 ? 3 : 0;
    case "reforco":
      return m.veiculos.some((o) => o.reforco) ? 3 : 0;
    case "bloqueio":
      return posicaoBloqueio(m, fug) ? 0 : 4;
    case "pregos":
      return posicaoPregos(m, fug) ? 0 : 4;
    case "barreiraMovel":
      return posicaoBarreiras(m, fug).length ? 0 : 4;
  }
  return 0;
}

export function posicaoPregos(m: Mundo, f: Veiculo): { s: number; x: number } | null {
  const base = f.s + B.funcoes.pregos.adiante;
  const fx = faixaDe(f.x);
  const pares = fx <= 0 ? [0, 1, 2] : fx >= 3 ? [2, 1, 0] : f.x < 0 ? [1, 0, 2] : [1, 2, 0];
  for (let k = 0; k < 6; k++)
    for (const p of pares) {
      const s = base + k * 16, x = -3.5 + p * 3.5;
      if (cabe(m, [ficticio("pregos", s, x)], s)) return { s, x };
    }
  return null;
}
export function posicaoBloqueio(m: Mundo, f: Veiculo): { s: number; xs: [number, number] } | null {
  const fx = faixaDe(f.x);
  const planos: [number, number][] = fx <= 1 ? [[-4.5, 0.45], [-4.5, 4.5], [-0.45, 4.5]] : [[-0.45, 4.5], [-4.5, 4.5], [-4.5, 0.45]];
  for (let k = 0; k < 6; k++) {
    const s = f.s + B.funcoes.bloqueio.adiante + k * 20;
    if (Math.abs(s - m.ultimoBloqueio) < B.funcoes.bloqueio.separacao) continue;
    for (const xs of planos) if (cabe(m, xs.map((x) => ficticio("bloqueio", s, x)), s)) return { s, xs };
  }
  return null;
}
export function posicaoBarreiras(m: Mundo, f: Veiculo): { s: number; x: number }[] {
  const F = B.funcoes.barreiraMovel;
  const fx = faixaDe(f.x);
  const ordem = [fx, fx >= 2 ? fx - 1 : fx + 1, fx];
  const out: { s: number; x: number }[] = [];
  for (let i = 0; i < 3; i++) {
    for (let k = 0; k < 3; k++) {
      const s = f.s + F.adiante + i * F.passo + k * 14;
      const x = FAIXAS[ordem[i]!]!;
      if (cabe(m, [ficticio("cavalete", s, x)], s)) {
        out.push({ s, x });
        break;
      }
    }
  }
  return out;
}
function proximoItem(m: Mundo, f: Veiculo): number {
  for (const i of m.pista.itens) if (i.s > f.s + 70 && i.s < f.s + B.funcoes.drone.alcance && !m.itensPegos.has(i.id)) return i.id;
  return -1;
}

/** Tenta usar a função do botão `i`. */
export function usarFuncao(m: Mundo, v: Veiculo, i: number): boolean {
  const f = v.funcoes()[i]!;
  const nao = podeUsar(m, v, i);
  if (nao) {
    m.evento("negado", v.id, 10 + nao, f, v.s, v.x);
    return false;
  }
  const fug = m.fugitivo!;
  const F = B.funcoes;
  switch (FUNCOES[f]!) {
    case "turbo":
      v.tTurbo = F.turbo.tempo;
      break;
    case "toque":
      v.tToque = F.toque.aviso;
      break;
    case "pregos": {
      const p = posicaoPregos(m, fug)!;
      m.criarDinamico("pregos", p.s, p.x, F.pregos.duracao, 0.6, v.id);
      break;
    }
    case "bloqueio": {
      const p = posicaoBloqueio(m, fug)!;
      m.ultimoBloqueio = p.s;
      p.xs.forEach((x, k) => m.criarDinamico("bloqueio", p.s, x, F.bloqueio.duracao, 0.6, v.id, k));
      break;
    }
    case "helicoptero":
      m.heli = F.helicoptero.tempo;
      m.heliDono = v.id;
      m.heliEscondido = 0;
      break;
    case "drone":
      m.drone = { t: 1.1, item: proximoItem(m, fug), dono: v.id };
      break;
    case "pulso":
      v.tPulso = F.pulso.mira;
      v.xPulso = fug.x;
      break;
    case "gancho":
      v.tGanchoAviso = F.gancho.aviso;
      break;
    case "reforco": {
      const r = m.criarVeiculo("policia", true, m.op.nivel ?? "normal", [0, 1, 11, 6]);
      r.reforco = true;
      r.tVida = F.reforco.tempo;
      r.s = r.as = Math.max(5, fug.s - F.reforco.atras);
      r.x = r.ax = fug.x > 0 ? -1.75 : 1.75;
      r.v = Math.max(35, fug.v + 4);
      r.energia = 30;
      break;
    }
    case "barreiraMovel":
      posicaoBarreiras(m, fug).forEach((p, k) => m.criarDinamico("cavalete", p.s, p.x, F.barreiraMovel.duracao, 0.5 + k * 0.35, v.id, 2));
      break;
    case "semaforo": {
      const fx = faixaDe(fug.x);
      m.corredor = { t: F.semaforo.tempo + F.semaforo.aviso, livre: fx <= 1 ? 2 : 0 };
      // garante trânsito suficiente para formar o corredor
      const fechadas = m.corredor.livre === 0 ? [2, 3] : [0, 1];
      for (let k = 0; k < 5; k++) {
        const s = fug.s + 235 + k * 24;
        const fa = fechadas[k % 2]!;
        if (m.carros.some((c) => Math.abs(c.s - s) < 13 && c.faixa === fa)) continue;
        m.carros.push(novoCarro(m.proxCarro++, k % 3 === 2 ? TRANSITO.indexOf("furgao") : k % 2, (k * 3) % 8, s, fa, 21));
      }
      break;
    }
    case "blindagem":
      v.tBlindTat = F.blindagem.tempo;
      break;
  }
  v.energia -= custo(f);
  v.porRecarga(i, recarga(f));
  m.evento("func", v.id, f, i, v.s, v.x);
  if (FUNCOES[f] !== "turbo" && FUNCOES[f] !== "blindagem") m.evento("avisoFunc", fug.id, f, v.id, fug.s, fug.x);
  return true;
}

/** Anda com as funções que levam tempo: toque, pulso, gancho, helicóptero, drone e corredor. */
export function passoFuncoes(m: Mundo, dt: number): void {
  const f = m.fugitivo;
  if (!f?.vivo) return;
  const F = B.funcoes;
  for (const v of m.veiculos) {
    if (v.fug || !v.vivo) continue;
    const ds = f.s - v.s;
    if (v.tToque > 0) {
      v.tToque -= dt;
      if (v.tToque <= 0) {
        v.tToque = 0;
        const dx = m.xVisto(v.id) - v.x;
        const encosta = ds > -1.5 && ds < 6 && Math.abs(dx) < F.toque.contato;
        if (encosta && f.tBlind <= 0 && m.rodopiar(f, F.toque.rodopio, Math.sign(dx) || 1)) {
          f.v *= 0.8;
          m.acerto(v.id, 1);
        } else m.evento("escapou", f.id, 1, v.id, f.s, f.x);
      }
    }
    if (v.tPulso > 0) {
      v.tPulso -= dt;
      if (Math.abs(f.x - v.xPulso) > F.pulso.tolerancia || Math.abs(ds) > F.pulso.alcance) {
        v.tPulso = 0;
        m.evento("escapou", f.id, 6, v.id, f.s, f.x);
      } else if (v.tPulso <= 0) {
        v.tPulso = 0;
        f.tSemNitro = F.pulso.corte;
        f.nitroLigado = 0;
        m.acerto(v.id, 6);
      }
    }
    if (v.tGanchoAviso > 0) {
      v.tGanchoAviso -= dt;
      if (v.tGanchoAviso <= 0) {
        v.tGanchoAviso = 0;
        if (Math.abs(ds) < F.gancho.alcance + 2 && Math.abs(f.x - v.x) < 5 && f.tBlind <= 0) {
          v.tGancho = F.gancho.tempo;
          v.zigGancho = 0;
          v.ladoGancho = 0;
          m.acerto(v.id, 7);
        } else m.evento("escapou", f.id, 7, v.id, f.s, f.x);
      }
    }
    if (v.tGancho > 0) {
      v.tGancho -= dt;
      const lado = f.vx > 3 ? 1 : f.vx < -3 ? -1 : 0;
      if (lado && lado !== v.ladoGancho) {
        if (v.ladoGancho) v.zigGancho++;
        v.ladoGancho = lado;
      }
      if (v.zigGancho >= F.gancho.zigueZague || Math.abs(ds) > 26) m.soltarGancho(v, 0);
      else if (v.tGancho < 0) v.tGancho = 0;
    }
  }
  if (m.heli > 0) {
    const escondido = f.tBloqueador > 0 || !!m.pista.zonaEm(f.s, "tunel") || !!m.pista.zonaEm(f.s, "neblina");
    if (escondido && !m.heliEscondido) m.evento("escapou", f.id, 4, m.heliDono, f.s, f.x);
    m.heliEscondido = escondido ? 1 : 0;
    m.heli = Math.max(0, m.heli - dt * (escondido ? 2.5 : 1));
  }
  if (m.drone.t > 0) {
    m.drone.t -= dt;
    if (m.drone.t <= 0) {
      m.drone.t = 0;
      if (!m.itensPegos.has(m.drone.item)) {
        m.itensPegos.add(m.drone.item);
        m.evento("itemApagado", m.drone.dono, m.drone.item, 0, f.s, f.x);
        m.acerto(m.drone.dono, 5);
      }
      m.drone.item = -1;
    }
  }
  if (m.corredor.t > 0) m.corredor.t = Math.max(0, m.corredor.t - dt);
}
