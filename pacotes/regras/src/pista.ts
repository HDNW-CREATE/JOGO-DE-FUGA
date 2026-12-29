import { B } from "./balance.ts";
import { Sorteio, misturar } from "./sorteio.ts";
import {
  FAIXAS, ITENS, TRANSITO, limitar, suave,
  type Ficha, type ItemPista, type Obstaculo, type PlanoTransito, type TipoObst, type TipoTransito, type TipoZona, type Zona,
} from "./tipos.ts";

/** Uma pista completa. Nasce inteira de uma semente: mesma semente, mesma pista. */
export class Pista {
  readonly comprimento: number;
  readonly n: number;
  /** curvatura (1/raio) por trecho de 5 m. Positivo = curva para a direita. */
  readonly curva: Float32Array;
  /** altura da estrada no começo de cada trecho */
  readonly altura: Float32Array;
  obstaculos: Obstaculo[] = [];
  zonas: Zona[] = [];
  itens: ItemPista[] = [];
  fichas: Ficha[] = [];
  transito: PlanoTransito[] = [];
  /** posição e lateral do melhor caminho em cada desvio, usado pelo item Reflexo e pelo trânsito */
  guia: { s: number; x: number }[] = [];

  constructor(readonly semente: number, readonly treino = false) {
    this.comprimento = treino ? B.pista.comprimentoTreino : B.pista.comprimento;
    this.n = Math.ceil(this.comprimento / B.pista.trecho) + 160;
    this.curva = new Float32Array(this.n);
    this.altura = new Float32Array(this.n + 1);
    criarZonas(this);
    criarTracado(this);
    if (treino) criarTreino(this);
    else {
      criarObstaculos(this);
      criarColetaveis(this);
      criarTransito(this);
    }
    this.obstaculos.sort((a, b) => a.s - b.s || a.id - b.id);
    this.itens.sort((a, b) => a.s - b.s);
    this.fichas.sort((a, b) => a.s - b.s);
    this.transito.sort((a, b) => a.s - b.s);
    this.guia.sort((a, b) => a.s - b.s);
  }

  /** Trecho de cenário: 0 cerrado, 1 serra, 2 mata, 3 ponte e cidade. */
  trecho(s: number): number {
    return limitar(Math.floor((s / this.comprimento) * 4), 0, 3);
  }
  curvaEm(s: number): number {
    const i = limitar(Math.floor(s / B.pista.trecho), 0, this.n - 1);
    return this.curva[i]!;
  }
  alturaEm(s: number): number {
    const f = limitar(s / B.pista.trecho, 0, this.n - 0.001);
    const i = Math.floor(f);
    return this.altura[i]! + (this.altura[i + 1]! - this.altura[i]!) * (f - i);
  }
  inclinacaoEm(s: number): number {
    const i = limitar(Math.floor(s / B.pista.trecho), 0, this.n - 1);
    return (this.altura[i + 1]! - this.altura[i]!) / B.pista.trecho;
  }
  zonaEm(s: number, tipo: TipoZona): Zona | null {
    for (const z of this.zonas) if (z.tipo === tipo && s >= z.s0 && s < z.s1) return z;
    return null;
  }
  /** 0 = asfalto seco, 1 = molhado */
  molhado(s: number): number {
    const L = this.comprimento / 4;
    return suave(L * 2 - 260, L * 2 + 60, s);
  }
  /** Alcance de visão, menor dentro da neblina. */
  visaoEm(s: number): number {
    let v = B.pista.visao;
    for (const z of this.zonas) {
      if (z.tipo !== "neblina") continue;
      const f = suave(z.s0 - 60, z.s0 + 40, s) * (1 - suave(z.s1 - 40, z.s1 + 60, s));
      v = Math.min(v, B.pista.visao + (B.obstaculos.neblina.visao - B.pista.visao) * f);
    }
    return v;
  }
  /** Empurrão do vento (m/s). */
  ventoEm(s: number, tempo: number): number {
    const z = this.zonaEm(s, "vento");
    if (!z) return 0;
    const f = suave(z.s0, z.s0 + 80, s) * (1 - suave(z.s1 - 80, z.s1, s));
    return z.dado * B.obstaculos.vento.forca * f * (0.72 + 0.28 * Math.sin(tempo * 1.7));
  }
  /** Até onde o centro do carro pode ir para cada lado. */
  limites(s: number, x: number, saida: { min: number; max: number }): void {
    const L = B.pista.limite;
    saida.min = -L;
    saida.max = L;
    for (const z of this.zonas) {
      if (s < z.s0 || s > z.s1) continue;
      if (z.tipo === "oficina") {
        const f = suave(z.s0, z.s0 + 18, s) * (1 - suave(z.s1 - 18, z.s1, s));
        const lim = L + (B.pista.limiteOficina - L) * f;
        if (z.dado > 0) saida.max = lim;
        else saida.min = -lim;
      } else if (z.tipo === "atalho") {
        const f = suave(z.s0, z.s0 + 45, s) * (1 - suave(z.s1 - 45, z.s1, s));
        const meio = s > z.s0 + 45 && s < z.s1 - 45;
        const lim = L + (B.pista.limiteAtalho - L) * f;
        if (!meio) {
          if (z.dado > 0) saida.max = lim;
          else saida.min = -lim;
        } else if (x * z.dado > 9.8) {
          // já está na estrada de terra: a mureta separa da pista
          if (z.dado > 0) {
            saida.min = 11;
            saida.max = lim;
          } else {
            saida.max = -11;
            saida.min = -lim;
          }
        }
      }
    }
  }
  noAtalho(s: number, x: number): boolean {
    const z = this.zonaEm(s, "atalho");
    return !!z && x * z.dado > 9.8;
  }
  /** O objeto em `s` é visto de `dist` metros antes, sem lombada no caminho? */
  visivel(s: number, dist: number, alturaObjeto = 0.7): boolean {
    const olho = s - dist;
    if (olho < 0) return true;
    const h0 = this.alturaEm(olho) + 2.9;
    const h1 = this.alturaEm(s) + alturaObjeto;
    for (let d = 10; d < dist - 5; d += 5) {
      if (this.alturaEm(olho + d) > h0 + ((h1 - h0) * d) / dist) return false;
    }
    return true;
  }
}

// ------------------------------------------------------------------ zonas
function criarZonas(p: Pista): void {
  const r = new Sorteio(misturar(p.semente, 11));
  const L = p.comprimento / 4;
  const z = (tipo: TipoZona, s0: number, s1: number, dado = 0) => p.zonas.push({ tipo, s0: Math.round(s0), s1: Math.round(s1), dado });
  if (p.treino) {
    z("oficina", 2480, 2550, 1);
    return;
  }
  const lado = () => (r.chance(0.5) ? 1 : -1);
  let a = L * r.entre(0.58, 0.72);
  z("atalho", a, a + r.entre(300, 360), lado());
  a = L + L * r.entre(0.2, 0.3);
  z("atalho", a, a + r.entre(300, 360), 1);
  a = L + L * r.entre(0.56, 0.62);
  z("tunel", a, a + r.entre(230, 290));
  a = L + L * r.entre(0.84, 0.88);
  z("oficina", a, a + 72, 1);
  z("chuva", L * 2 - 120, L * 3 + 200);
  a = L * 2 + L * r.entre(0.16, 0.24);
  z("neblina", a, a + r.entre(300, 380));
  a = L * 2 + L * r.entre(0.44, 0.5);
  z("atalho", a, a + r.entre(300, 340), lado());
  a = L * 2 + L * r.entre(0.68, 0.76);
  z("neblina", a, a + r.entre(320, 420));
  a = L * 3 + 130;
  const ponte = r.entre(880, 980);
  z("ponte", a, a + ponte);
  z("vento", a + 140, a + ponte - 120, lado());
  a = L * 3 + L * r.entre(0.5, 0.56);
  z("oficina", a, a + 72, 1);
}
function emZona(p: Pista, s: number, tipos: TipoZona[], folga = 0): boolean {
  return p.zonas.some((z) => tipos.includes(z.tipo) && s >= z.s0 - folga && s <= z.s1 + folga);
}

// ------------------------------------------------------------------ traçado
function criarTracado(p: Pista): void {
  const r = new Sorteio(misturar(p.semente, 22));
  const T = B.pista.trecho;
  const RAIO: [number, number][] = [[480, 900], [252, 460], [300, 620], [360, 800]];
  let i = p.treino ? 60 : 50; // começo reto
  let sinal = r.chance(0.5) ? 1 : -1;
  while (i < p.n - 60) {
    const sec = p.trecho(i * T);
    const reto = Math.floor(r.entre(sec === 1 ? 8 : 16, sec === 1 ? 26 : 50));
    i += reto;
    const naPonte = emZona(p, i * T, ["ponte"], 60);
    const [r0, r1] = RAIO[p.treino ? 0 : sec]!;
    const k = naPonte ? 1 / 1600 : 1 / r.entre(r0, r1);
    const entra = Math.floor(r.entre(10, 18));
    const meio = Math.floor(r.entre(8, sec === 1 ? 26 : 34));
    const total = entra * 2 + meio;
    for (let j = 0; j < total && i + j < p.n; j++) {
      const f = suave(0, entra, j) * (1 - suave(total - entra, total, j));
      p.curva[i + j] = sinal * k * f;
    }
    i += total;
    sinal = r.chance(0.72) ? -sinal : sinal;
  }
  // altura: rampas suaves encadeadas
  const INC = [0.026, 0.055, 0.04, 0.026];
  let h = 0;
  let inc = 0;
  i = 0;
  while (i < p.n) {
    const s = i * T;
    const sec = p.trecho(s);
    const plano = emZona(p, s, ["ponte"], 90) || s < 160;
    const alvo = plano ? 0 : r.entre(-INC[sec]!, INC[sec]!) * (h > 60 ? 0.4 : 1) - (h > 40 ? 0.01 : h < -20 ? -0.012 : 0);
    const dur = Math.floor(plano ? 12 : r.entre(22, 46));
    const inc0 = inc;
    for (let j = 0; j < dur && i < p.n; j++, i++) {
      inc = inc0 + (alvo - inc0) * suave(0, dur * 0.75, j);
      p.altura[i] = h;
      h += inc * T;
    }
  }
  p.altura[p.n] = h;
}

// ------------------------------------------------------------------ obstáculos
/** tamanho (largura, comprimento) de cada obstáculo em metros */
export const TAMANHO: Record<TipoObst, [number, number]> = {
  lama: [3.2, 9], poca: [3.1, 8], oleo: [2.8, 5], buraco: [1.5, 1.4], areia: [3.2, 14], cone: [0.42, 0.42], barreira: [3.0, 0.7],
  cavalete: [2.4, 0.5], tronco: [3.3, 0.8], pedra: [1.9, 1.7], galhos: [6.5, 9], quebraMolas: [14, 1.6], caixa: [1.2, 1.1], fio: [3.0, 5],
  rampa: [3.1, 6.5], placaObra: [1.2, 0.2], setaObra: [2.6, 0.6], placaAviso: [1.1, 0.2], bloqueio: [4.9, 2.1], pregos: [7, 0.9],
};
/** Obstáculos que ocupam a faixa toda ou não atrapalham a passagem. */
export const NAO_BLOQUEIA: ReadonlySet<TipoObst> = new Set<TipoObst>(["galhos", "quebraMolas", "placaObra", "placaAviso", "rampa"]);
/** Obstáculos que exigem aviso com antecedência. */
export const PERIGOSO: ReadonlySet<TipoObst> = new Set<TipoObst>(["barreira", "tronco", "pedra", "cavalete", "setaObra", "bloqueio", "pregos", "caixa", "fio"]);

type Pesos = readonly (readonly [string, number])[];
const EVENTOS: Pesos[] = [
  [["buraco", 3], ["areia", 2.4], ["cones", 2], ["cavalete", 2], ["galhos", 1.2], ["oleo", 1.6], ["tronco", 1], ["rampa", 1.4], ["quebraMolas", 0.6]],
  [["pedra", 3.2], ["tronco", 1.8], ["buraco", 2], ["areia", 1.4], ["rampa", 1.8], ["oleo", 1.3], ["cavalete", 1.4], ["galhos", 0.8], ["cones", 0.8]],
  [["lama", 3.2], ["poca", 2.8], ["galhos", 2], ["tronco", 2], ["fio", 1.6], ["buraco", 1.4], ["cavalete", 1], ["rampa", 1]],
  [["obras", 2.8], ["barreira", 2.2], ["poca", 1.6], ["cones", 1.4], ["oleo", 1.2], ["fio", 1.1], ["quebraMolas", 1.4], ["cavalete", 1.5], ["caixa", 1.2]],
];

function criarObstaculos(p: Pista): void {
  const r = new Sorteio(misturar(p.semente, 33));
  let id = 1;
  const por = (tipo: TipoObst, s: number, x: number, dado = 0, larg?: number, comp?: number) => {
    const t = TAMANHO[tipo];
    p.obstaculos.push({ id: id++, tipo, s: Math.round(s * 10) / 10, x: Math.round(x * 100) / 100, larg: larg ?? t[0], comp: comp ?? t[1], dado });
  };
  const VR = B.carro.fugitivo.vMax;
  let livre = 1; // faixa livre anterior
  let s = 300;
  const fim = p.comprimento - 160;
  while (s < fim) {
    const sec = p.trecho(s);
    const prog = s / p.comprimento;
    const leve = s < B.pista.inicioLeve;
    // procura um lugar visível de longe (nunca logo depois de lombada cega)
    let tent = 0;
    while (tent < 10 && (!p.visivel(s, B.pista.avisoAntes) || emZona(p, s, ["oficina"], 30))) {
      s += 15;
      tent++;
    }
    if (tent === 10 || s >= fim) {
      s += 30;
      continue;
    }
    let ev = leve ? r.um(["cones", "galhos", "areia"]) : r.peso(EVENTOS[sec]!);
    const naPonte = emZona(p, s, ["ponte"], 20);
    const noTunel = emZona(p, s, ["tunel"], 30);
    if (naPonte && !["cones", "oleo", "cavalete", "caixa", "poca", "barreira"].includes(ev)) ev = r.um(["cones", "cavalete", "caixa", "poca"]);
    if (noTunel) ev = r.um(["cones", "oleo", "buraco"]);
    // quantas faixas fechar cresce com o trecho; sempre sobra uma faixa inteira
    const maxFecha = leve ? 1 : sec === 0 ? 2 : 3;
    let fecha = r.inteiro(1, maxFecha);
    if (["barreira", "tronco", "cavalete"].includes(ev) && !leve) fecha = Math.max(2, Math.min(3, fecha));
    let desloca = r.inteiro(-2, 2);
    if (livre + desloca < 0 || livre + desloca > 3) desloca = -desloca;
    const nova = limitar(livre + desloca, 0, 3);
    let compEvento = 0;
    const outras = [0, 1, 2, 3].filter((f) => f !== nova);
    // embaralha
    for (let i = outras.length - 1; i > 0; i--) {
      const j = r.inteiro(0, i);
      [outras[i], outras[j]] = [outras[j]!, outras[i]!];
    }
    const fechadas = outras.slice(0, fecha);
    const cx = (f: number, var_ = 0) => FAIXAS[f]! + r.entre(-var_, var_);
    let exigeDesvio = true;
    switch (ev) {
      case "buraco":
        for (const f of fechadas) por("buraco", s + r.entre(-6, 6), cx(f, 0.8), r.inteiro(0, 2));
        compEvento = 12;
        break;
      case "areia":
      case "lama":
      case "poca":
      case "oleo": {
        for (const f of fechadas.slice(0, 2)) por(ev, s + r.entre(0, 8), cx(f, 0.12), r.inteiro(0, 2));
        compEvento = 16;
        break;
      }
      case "cones": {
        const f = fechadas[0]!;
        const n = 4;
        for (let i = 0; i < n; i++) por("cone", s + i * 4, FAIXAS[f]! - 1.2 + i * 0.8);
        if (fecha > 1 && !leve) por("cavalete", s + 10, cx(fechadas[1]!, 0.3), r.inteiro(0, 1));
        compEvento = 16;
        break;
      }
      case "cavalete":
      case "barreira":
        for (const f of fechadas) por(ev, s, cx(f, 0.15), r.inteiro(0, 1));
        break;
      case "tronco": {
        for (const f of fechadas) por("tronco", s, cx(f, 0.05), r.inteiro(0, 1));
        if (r.chance(0.55)) por("rampa", s - 16, FAIXAS[fechadas[0]!]!, 0);
        break;
      }
      case "rampa": {
        const f = fechadas[0]!;
        por("rampa", s, FAIXAS[f]!, 0);
        const depois = r.um(["cavalete", "tronco", "poca"] as const);
        const t = sec === 2 || sec === 3 ? depois : depois === "poca" ? "areia" : depois;
        por(t, s + 18, cx(f, 0.05), 0);
        if (fecha > 1) por(t, s + 18, cx(fechadas[1]!, 0.05), 1);
        compEvento = 26;
        break;
      }
      case "pedra": {
        const lado = r.chance(0.5) ? 1 : -1;
        const n = Math.min(fechadas.length, 2);
        for (let i = 0; i < n; i++) por("pedra", s + i * 9, cx(fechadas[i]!, 0.6), lado * (1 + r.inteiro(0, 2)));
        por("placaAviso", s - 190, lado * 9.5, 1);
        compEvento = 12;
        break;
      }
      case "galhos":
        por("galhos", s, r.entre(-3, 3), r.inteiro(0, 1));
        compEvento = 9;
        exigeDesvio = false;
        break;
      case "quebraMolas":
        por("quebraMolas", s, 0);
        por("placaAviso", s - 170, 9.5, 2);
        exigeDesvio = false;
        break;
      case "caixa":
        for (const f of fechadas) por("caixa", s + r.entre(-5, 5), cx(f, 0.8), r.inteiro(0, 1));
        compEvento = 10;
        break;
      case "fio": {
        const f = fechadas[0]!;
        por("fio", s, cx(f, 0.1));
        if (fecha > 1) por("cavalete", s + 4, cx(fechadas[1]!, 0.2), 0);
        por("placaAviso", s - 175, 9.5, 3);
        compEvento = 6;
        break;
      }
      case "obras": {
        // fecha uma ou duas faixas de um lado só
        const lado = nova <= 1 ? 1 : -1; // lado fechado
        const n = r.inteiro(1, 2);
        const comp = r.entre(80, 130);
        const borda = lado > 0 ? 7 - 3.5 * n : -7 + 3.5 * n;
        const s0 = s + 30;
        if (emZona(p, s0 + comp / 2, ["oficina", "ponte"], comp) || !p.visivel(s0, B.pista.avisoAntes)) {
          for (const f of fechadas) por("cavalete", s, cx(f, 0.15), 0);
          break;
        }
        p.zonas.push({ tipo: "obras", s0: Math.round(s), s1: Math.round(s0 + comp), dado: lado * n });
        por("placaObra", s0 - B.obstaculos.obrasAviso, lado * 9.5, n);
        por("placaObra", s0 - 140, lado * 9.5, 10 + n);
        for (let i = 0; i < 7; i++) por("cone", s + i * 4.4, lado * 7 + (borda - lado * 7) * ((i + 1) / 7) + lado * 0.35);
        for (let d = 8; d < comp; d += 12) por("cone", s0 + d, borda + lado * 0.35);
        for (let k = 0; k < n; k++) {
          const xf = lado * (5.25 - 3.5 * k);
          por(k === 0 ? "setaObra" : "barreira", s0 + 2, xf, -lado);
          por("barreira", s0 + comp * 0.5, xf, 0);
        }
        // a faixa livre fica do outro lado
        livre = lado > 0 ? Math.min(nova, 3 - n) : Math.max(nova, n);
        p.guia.push({ s, x: FAIXAS[livre]! }, { s: s0 + comp, x: FAIXAS[livre]! });
        s = s0 + comp + VR * B.pista.tempoEntreDesvios + r.entre(20, 60);
        continue;
      }
    }
    if (exigeDesvio) {
      p.guia.push({ s, x: FAIXAS[nova]! });
      livre = nova;
    }
    // espaço até o próximo: nunca menos que 1,2 s em velocidade máxima
    const minimo = VR * B.pista.tempoEntreDesvios + 8;
    const base = r.entre(118, 205) * (1.12 - 0.42 * prog);
    s += compEvento + Math.max(minimo, leve ? 170 : base);
  }
  // perigos dentro dos atalhos: buracos e pedras alternados, sempre com passagem
  for (const z of p.zonas) {
    if (z.tipo !== "atalho") continue;
    let lado = r.chance(0.5) ? 1 : -1;
    for (let a = z.s0 + 85; a < z.s1 - 60; a += r.entre(72, 90)) {
      por(r.chance(0.6) ? "buraco" : "pedra", a, z.dado * (13.3 + lado * 1.75), 0, 1.5, 1.4);
      lado = -lado;
    }
    por("placaAviso", z.s0 - 120, z.dado * 9.5, 4);
  }
  for (const z of p.zonas) {
    if (z.tipo === "oficina") por("placaAviso", z.s0 - 190, z.dado * 9.5, 5);
    if (z.tipo === "neblina") por("placaAviso", z.s0 - 130, 9.5, 6);
    if (z.tipo === "vento") por("placaAviso", z.s0 - 40, 9.5, 7);
    if (z.tipo === "tunel") por("placaAviso", z.s0 - 160, 9.5, 8);
  }
}

// ------------------------------------------------------------------ itens e fichas
const PESO_ITEM: Pesos = [
  ["nitro", 3], ["blindagem", 1.6], ["reparo", 1.7], ["fumaca", 1.4], ["oleo", 1.2], ["pulso", 1.2], ["ima", 0.9], ["todoTerreno", 1],
  ["bloqueador", 0.8], ["isca", 0.7], ["reforcado", 0.9], ["reflexo", 0.8],
];
function criarColetaveis(p: Pista): void {
  const r = new Sorteio(misturar(p.semente, 44));
  let id = 1;
  const livreEm = (s: number, x: number, folga: number) =>
    !p.obstaculos.some((o) => !NAO_BLOQUEIA.has(o.tipo) && Math.abs(o.s - s) < folga + o.comp / 2 && Math.abs(o.x - x) < o.larg / 2 + 1.3) &&
    !p.zonas.some((z) => z.tipo === "obras" && s > z.s0 - 10 && s < z.s1 + 10 && (z.dado > 0 ? x > 7 - 3.5 * z.dado : x < -7 - 3.5 * z.dado));
  for (let s = 420; s < p.comprimento - 200; s += r.entre(0.82, 1.18) * B.itens.aCada) {
    const ordem = [0, 1, 2, 3].sort((a, b) => ((a * 7 + Math.floor(s)) % 4) - ((b * 7 + Math.floor(s)) % 4));
    const f = ordem.find((k) => livreEm(s, FAIXAS[k]!, 22));
    if (f === undefined) continue;
    p.itens.push({ id: id++, s: Math.round(s), x: FAIXAS[f]!, tipo: ITENS.indexOf(r.peso(PESO_ITEM) as (typeof ITENS)[number]) });
  }
  // um item bom dentro de cada atalho
  for (const z of p.zonas) {
    if (z.tipo === "atalho") p.itens.push({ id: id++, s: Math.round((z.s0 + z.s1) / 2 + 20), x: z.dado * 13.3, tipo: ITENS.indexOf(r.um(["nitro", "blindagem", "reparo"])) });
  }
  let idf = 1;
  for (let s = 260; s < p.comprimento - 120; s += r.entre(130, 260)) {
    const f = r.inteiro(0, 3);
    const x = FAIXAS[f]!;
    // desenhos: seta, arco e losango (nunca fila reta)
    const desenho = r.inteiro(0, 2);
    const pts: [number, number][] =
      desenho === 0 ? [[0, 0], [7, -0.9], [7, 0.9], [14, -1.8], [14, 1.8]]
        : desenho === 1 ? [[0, -1.7], [6, -0.7], [13, 0], [20, -0.7], [26, -1.7]]
          : [[0, 0], [7, -1.1], [7, 1.1], [14, 0]];
    for (const [ds, dx] of pts) if (livreEm(s + ds, x + dx, 6)) p.fichas.push({ id: idf++, s: Math.round((s + ds) * 10) / 10, x: x + dx });
  }
}

// ------------------------------------------------------------------ trânsito
function criarTransito(p: Pista): void {
  const r = new Sorteio(misturar(p.semente, 55));
  const PESOS: readonly (readonly [TipoTransito, number])[][] = [
    [["hatch", 3], ["seda", 3], ["picape", 2.4], ["suv", 1.6], ["moto", 1.4], ["carga", 1.5], ["bau", 1], ["furgao", 1]],
    [["hatch", 2], ["seda", 2], ["picape", 2], ["suv", 2], ["bau", 1.7], ["carga", 1.7], ["onibus", 1.2], ["moto", 1]],
    [["hatch", 2], ["seda", 2], ["picape", 2], ["bau", 1.7], ["carga", 1.4], ["furgao", 1.4], ["onibus", 1]],
    [["hatch", 3], ["seda", 3], ["suv", 2], ["furgao", 2], ["moto", 2], ["microonibus", 1.8], ["onibus", 1.6], ["bau", 1.1], ["carga", 1]],
  ];
  let id = 1;
  let ult = -1;
  for (let s = 260; s < p.comprimento + 200; ) {
    const sec = p.trecho(s);
    let f = r.inteiro(0, 3);
    if (f === ult) f = (f + r.inteiro(1, 3)) % 4;
    ult = f;
    const tipo = r.peso(PESOS[sec]!);
    if (["bau", "carga", "onibus"].includes(tipo) && f === 0) f = 2; // pesados ficam à direita
    p.transito.push({ id: id++, s: Math.round(s), faixa: f, tipo: TRANSITO.indexOf(tipo), cor: r.inteiro(0, 7), v: B.transito.velocidades[f]! + r.entre(-0.6, 0.6) });
    s += B.transito.espacamento[sec]! * r.entre(0.62, 1.4) * (s < B.pista.inicioLeve ? 1.4 : 1);
  }
}

// ------------------------------------------------------------------ treino
function criarTreino(p: Pista): void {
  let id = 1;
  const por = (tipo: TipoObst, s: number, x: number, dado = 0) => {
    const t = TAMANHO[tipo];
    p.obstaculos.push({ id: id++, tipo, s, x, larg: t[0], comp: t[1], dado });
  };
  const item = (nome: string, s: number, x: number) => p.itens.push({ id: p.itens.length + 1, s, x, tipo: ITENS.indexOf(nome as (typeof ITENS)[number]) });
  for (let i = 0; i < 4; i++) por("cone", 420 + i * 4, -5.9 + i * 0.8);
  for (let i = 0; i < 4; i++) por("cone", 560 + i * 4, 4 + i * 0.8);
  por("cavalete", 720, -1.75);
  por("cavalete", 720, 1.75);
  por("lama", 900, -5.25);
  por("lama", 900, -1.75);
  por("buraco", 1020, 1.75);
  item("nitro", 1120, -1.75);
  item("blindagem", 1240, 1.75);
  por("barreira", 1400, -1.75);
  por("barreira", 1400, 1.75);
  por("barreira", 1400, 5.25);
  por("rampa", 1600, 1.75);
  por("tronco", 1620, 1.75);
  por("tronco", 1620, -1.75);
  por("quebraMolas", 1800, 0);
  por("placaAviso", 1630, 9.5, 2);
  item("fumaca", 1950, -1.75);
  item("oleo", 2050, 1.75);
  por("poca", 2180, 1.75);
  por("oleo", 2300, -1.75);
  por("placaAviso", 2300, 9.5, 5);
  item("pulso", 2700, 1.75);
  for (let i = 0; i < 26; i++) p.fichas.push({ id: i + 1, s: 300 + i * 100, x: FAIXAS[(i * 3) % 4]! });
  let k = 1;
  for (let s = 800; s < 3000; s += 210) p.transito.push({ id: k++, s, faixa: k % 4, tipo: [0, 1, 3, 7][k % 4]!, cor: k % 8, v: 23 });
  p.guia.push({ s: 720, x: -5.25 }, { s: 900, x: 1.75 }, { s: 1400, x: -5.25 }, { s: 1620, x: 5.25 });
}

// ------------------------------------------------------------------ prova de passagem
export interface Bloco { s0: number; s1: number; livres: [number, number][] }

/** Junta obstáculos próximos e devolve os vãos livres no asfalto em cada ponto. */
export function blocosDaPista(p: Pista, extras: readonly Obstaculo[] = []): Bloco[] {
  const lista = [...p.obstaculos, ...extras].filter((o) => !NAO_BLOQUEIA.has(o.tipo) && Math.abs(o.x) < 9).sort((a, b) => a.s - b.s);
  const blocos: Bloco[] = [];
  let i = 0;
  while (i < lista.length) {
    const grupo = [lista[i]!];
    let fim = lista[i]!.s + lista[i]!.comp / 2;
    let j = i + 1;
    while (j < lista.length && lista[j]!.s - lista[j]!.comp / 2 < fim + 5) {
      grupo.push(lista[j]!);
      fim = Math.max(fim, lista[j]!.s + lista[j]!.comp / 2);
      j++;
    }
    blocos.push({ s0: grupo[0]!.s - grupo[0]!.comp / 2, s1: fim, livres: vaosLivres(grupo) });
    i = j;
  }
  return blocos;
}
/** Vãos sem obstáculo entre -7 e 7 (as quatro faixas). */
export function vaosLivres(obst: readonly { x: number; larg: number }[]): [number, number][] {
  const oc = obst.map((o) => [o.x - o.larg / 2, o.x + o.larg / 2] as [number, number]).sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  let x = -7;
  for (const [a, b] of oc) {
    if (a - x > 0.01) out.push([x, Math.min(a, 7)]);
    x = Math.max(x, b);
    if (x >= 7) break;
  }
  if (x < 7) out.push([x, 7]);
  return out;
}
/** Existe passagem de pelo menos 3,5 m perto de `s`, contando obstáculos extras? */
export function temPassagem(p: Pista, extras: readonly Obstaculo[], s0: number, s1: number): boolean {
  const perto = [...p.obstaculos, ...extras].filter((o) => !NAO_BLOQUEIA.has(o.tipo) && Math.abs(o.x) < 9 && o.s + o.comp / 2 > s0 && o.s - o.comp / 2 < s1);
  return vaosLivres(perto).some(([a, b]) => b - a >= B.pista.passagemMinima - 0.02);
}
/**
 * Prova que a pista tem saída: em cada bloco existe um vão de 3,5 m, e dá para ir de um vão
 * ao próximo com a velocidade lateral do carro, em velocidade máxima normal.
 */
export function provarPassagem(p: Pista): { ok: boolean; motivo: string } {
  const V = B.carro.fugitivo.vMax;
  const LAT = B.carro.fugitivo.lateral * 0.86;
  const MEIO = B.carro.fugitivo.largura / 2;
  let alcance: [number, number][] = [[-7 + MEIO, 7 - MEIO]];
  let sAnt = 0;
  for (const b of blocosDaPista(p)) {
    const largos = b.livres.filter(([a, c]) => c - a >= B.pista.passagemMinima - 0.02);
    if (!largos.length) return { ok: false, motivo: `sem vão de 3,5 m em s=${b.s0.toFixed(0)}` };
    const d = Math.max(0, ((b.s0 - sAnt) / V - 0.12) * LAT);
    const novo: [number, number][] = [];
    for (const [a, c] of largos) {
      const la = a + MEIO, lc = c - MEIO;
      for (const [u, w] of alcance) {
        const x0 = Math.max(la, u - d), x1 = Math.min(lc, w + d);
        if (x1 >= x0) novo.push([x0, x1]);
      }
    }
    if (!novo.length) return { ok: false, motivo: `não dá tempo de desviar em s=${b.s0.toFixed(0)}` };
    // junta intervalos que se tocam
    novo.sort((a, b) => a[0] - b[0]);
    alcance = [novo[0]!];
    for (const n of novo.slice(1)) {
      const u = alcance[alcance.length - 1]!;
      if (n[0] <= u[1] + 1e-6) u[1] = Math.max(u[1], n[1]);
      else alcance.push(n);
    }
    sAnt = b.s1;
  }
  return { ok: true, motivo: "" };
}
