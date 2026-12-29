import { B, limitar, suave, type Pista } from "@fuga/regras";

/** Colunas do terreno, em metros a partir do centro. As duas primeiras fazem a beira da ponte. */
export const COLUNAS = [9.35, 9.62, 12.5, 18, 28, 48, 90, 165] as const;
const NC = COLUNAS.length;
const T = B.pista.trecho;

function sorteado(i: number, semente: number): number {
  let h = Math.imul(i ^ (semente * 374761393), 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Ruído suave em uma dimensão, de 0 a 1. */
export function onda(v: number, semente: number): number {
  const i = Math.floor(v), f = v - i;
  const t = f * f * (3 - 2 * f);
  return sorteado(i, semente) * (1 - t) + sorteado(i + 1, semente) * t;
}
export { sorteado };

/** Forma do terreno dos dois lados da estrada, calculada uma vez por pista. */
export class Relevo {
  /** altura em relação à estrada: [trecho][lado][coluna] */
  readonly h: Float32Array;
  readonly atalho: Float32Array;
  readonly oficina: Float32Array;
  readonly ponte: Float32Array;
  readonly tunel: Float32Array;
  readonly cidade: Float32Array;
  readonly molhado: Float32Array;
  /** direção acumulada da estrada, usada para girar o fundo */
  readonly rumo: Float32Array;
  /** -1 = barranco à esquerda e vale à direita; 1 = o contrário */
  readonly lado: Float32Array;
  readonly n: number;

  constructor(readonly pista: Pista) {
    const n = (this.n = pista.n);
    this.h = new Float32Array(n * 2 * NC);
    this.atalho = new Float32Array(n);
    this.oficina = new Float32Array(n);
    this.ponte = new Float32Array(n);
    this.tunel = new Float32Array(n);
    this.cidade = new Float32Array(n);
    this.molhado = new Float32Array(n);
    this.rumo = new Float32Array(n + 1);
    this.lado = new Float32Array(n);
    const L = pista.comprimento / 4;
    const sem = pista.semente % 100003;
    for (let i = 0; i < n; i++) {
      this.rumo[i + 1] = this.rumo[i]! + pista.curva[i]! * T;
      const s = i * T;
      this.molhado[i] = pista.treino ? 0 : pista.molhado(s);
      for (const z of pista.zonas) {
        if (s < z.s0 - 1 || s >= z.s1) continue;
        const f = suave(z.s0, z.s0 + 45, s) * (1 - suave(z.s1 - 45, z.s1, s));
        if (z.tipo === "atalho") this.atalho[i] = z.dado * f;
        else if (z.tipo === "oficina") this.oficina[i] = z.dado * suave(z.s0, z.s0 + 15, s) * (1 - suave(z.s1 - 15, z.s1, s));
        else if (z.tipo === "ponte") this.ponte[i] = 1;
        else if (z.tipo === "tunel") this.tunel[i] = 1;
      }
      let fimPonte = L * 3;
      for (const z of pista.zonas) if (z.tipo === "ponte") fimPonte = z.s1;
      this.cidade[i] = pista.treino ? 0 : suave(fimPonte - 10, fimPonte + 90, s);
      // barranco do lado de fora da curva: a vista fica livre por dentro
      let k = 0;
      for (let j = Math.max(0, i - 10); j <= Math.min(n - 1, i + 16); j++) k += pista.curva[j]!;
      this.lado[i] = limitar((k / 27) * 700 + (onda(i / 34, sem + 5) - 0.5) * 1.3, -1, 1);
    }
    for (let i = 0; i < n; i++) this.perfil(i, sem, L);
  }

  private perfil(i: number, sem: number, L: number): void {
    const s = i * T;
    const p = this.pista;
    const f = p.treino ? 0.4 : s / L; // 0 a 4
    // peso de cada paisagem
    const w = [0, 0, 0, 0];
    const k = limitar(Math.floor(f), 0, 3);
    w[k] = 1;
    const m = Math.round(f);
    const d = (f - m) * L;
    if (m >= 1 && m <= 3 && Math.abs(d) < 200) {
      const t = suave(-200, 200, d);
      w[k] = 0;
      w[m - 1] = 1 - t;
      w[m] = t;
    }
    for (let l = 0; l < 2; l++) {
      const sinal = l ? 1 : -1;
      const g = (c: number, e: number) => onda((s + c * 37) / e + l * 91.7, sem + c * 13 + l * 7);
      const alto = this.lado[i]! * -sinal; // >0 barranco, <0 vale
      const sobe = Math.max(0, alto), desce = Math.max(0, -alto);
      const cer = [-0.06, -0.08, -0.35, -0.1 + g(3, 60) * 0.7, g(4, 90) * 1.6 - 0.2, g(5, 130) * 3.2 - 0.6, g(6, 170) * 6 - 1, -5];
      const ser = [
        -0.04, -0.05, 0.25 * sobe - 0.35 * desce,
        sobe * (3.4 + 3.6 * g(3, 34)) - desce * (3.2 + g(3, 60) * 1.5) + 0.2,
        sobe * (8.5 + 6 * g(4, 44)) - desce * (9 + 3 * g(4, 80)) + 0.4,
        sobe * (15 + 11 * g(5, 70)) - desce * (20 + 6 * g(5, 100)) + 0.8,
        sobe * (26 + 20 * g(6, 110)) - desce * (44 + 8 * g(6, 140)) + 2,
        sobe * 12 - desce * 70 - 4, // encosta de trás: o morro termina em descida, não em parede
      ];
      const mat = [-0.05, -0.08, 0.1 + sobe * 0.5, 0.5 + g(3, 36) * 1.6 + sobe * 1.8 - desce, 1.6 + g(4, 50) * 3 + sobe * 3.6 - desce * 2.4, 3.5 + g(5, 80) * 6 + sobe * 4 - desce * 4, 8 + g(6, 120) * 12 - desce * 4, -3 - desce * 8];
      const cid = [0.12, 0.13, 0.13, 0.13, 0.13, 0.13, 0.13, 0.13];
      const at = Math.max(0, this.atalho[i]! * sinal), ofi = Math.max(0, this.oficina[i]! * sinal);
      const naPonte = this.ponte[i]!, noTunel = this.tunel[i]!;
      let boca = 0;
      if (!noTunel) for (let j = 1; j <= 22 && !boca; j++) if (this.tunel[i + j] || this.tunel[i - j]) boca = 1 - (j - 1) / 22;
      for (let c = 0; c < NC; c++) {
        let h = cer[c]! * w[0]! + ser[c]! * w[1]! + mat[c]! * w[2]! + cid[c]! * w[3]!;
        if (at > 0) h = h * (1 - at) + (c <= 3 ? [0, 0, 0, 0.35][c]! : h) * at;
        if (ofi > 0) h = h * (1 - ofi) + (c <= 3 ? [0, 0, 0, 0.1][c]! : h) * ofi;
        if (noTunel) h = [0, 0, 9, 13, 18, 24, 32, -8][c]!;
        else if (boca > 0 && c >= 2) {
          // o morro do túnel cresce aos poucos: longe da pista começa antes
          const sub = suave(0, 1, limitar((boca - [0, 0, 0.82, 0.55, 0.30, 0.1, 0, 0][c]!) / (1 - [0, 0, 0.82, 0.55, 0.30, 0.1, 0, 0][c]!), 0, 1));
          h += ([0, 0, 9, 13, 18, 24, 32, -8][c]! - h) * sub;
        }
        if (naPonte) h = c === 0 ? 0 : -13;
        this.h[(i * 2 + l) * NC + c] = h;
      }
    }
  }

  coluna(i: number, lado: number, c: number): number {
    const k = i < 0 ? 0 : i >= this.n ? this.n - 1 : i;
    return this.h[(k * 2 + lado) * NC + c]!;
  }
  /** Altura do terreno em qualquer ponto, em relação à estrada. */
  em(s: number, x: number): number {
    const ax = Math.abs(x);
    if (ax <= COLUNAS[0]) return 0;
    const l = x > 0 ? 1 : 0;
    const f = limitar(s / T, 0, this.n - 1.001);
    const i = Math.floor(f), t = f - i;
    let c = 0;
    while (c < NC - 2 && COLUNAS[c + 1]! < ax) c++;
    const u = limitar((ax - COLUNAS[c]!) / (COLUNAS[c + 1]! - COLUNAS[c]!), 0, 1);
    const a = this.h[(i * 2 + l) * NC + c]! * (1 - u) + this.h[(i * 2 + l) * NC + c + 1]! * u;
    const b = this.h[((i + 1) * 2 + l) * NC + c]! * (1 - u) + this.h[((i + 1) * 2 + l) * NC + c + 1]! * u;
    return a * (1 - t) + b * t;
  }
  /** valor de uma zona em `s`, com passagem suave */
  valor(v: Float32Array, s: number): number {
    const f = limitar(s / T, 0, this.n - 1.001);
    const i = Math.floor(f);
    return v[i]! + (v[i + 1]! - v[i]!) * (f - i);
  }
  rumoEm(s: number): number {
    const f = limitar(s / T, 0, this.n - 0.001);
    const i = Math.floor(f);
    return this.rumo[i]! + (this.rumo[i + 1]! - this.rumo[i]!) * (f - i);
  }
}
