import { limitar } from "@fuga/regras";
import type { Estrada } from "./estrada.ts";
import { TIPO, rgba, type Lote } from "./lote.ts";
import type { Luz } from "./luz.ts";
import type { Marcas } from "./marcas.ts";

export const PO = { agua: 0, lama: 1, poeira: 2, fumaca: 3, faisca: 4, folha: 5, caco: 6, cortina: 7, areia: 8, pena: 9 } as const;
// figura, luz própria, gravidade, arrasto, cresce, tamanho, vida
const JEITO = [
  ["gota", 0, 11, 0.5, 0.35, 0.07, 0.6],
  ["barro", 0, 15, 0.4, 0.1, 0.10, 0.75],
  ["fumaca0", 0, -0.35, 2.2, 1.9, 0.42, 1.3],
  ["fumaca1", 0, -0.6, 2.6, 1.7, 0.36, 1.2],
  ["faisca", 1, 12, 0.6, -0.06, 0.06, 0.5],
  ["folha", 0, 2.4, 2.4, 0, 0.09, 1.6],
  ["caco", 0, 13, 0.4, 0, 0.09, 0.9],
  ["fumaca2", 0, -0.35, 1.8, 2.1, 0.8, 2.6],
  ["fumaca3", 0, 0.8, 2.4, 1.5, 0.34, 0.9],
  ["fumaca3", 0, -0.2, 2.4, 1.2, 0.3, 0.8],
] as const;

let semente = 1234567;
/** Sorteio rápido só para enfeite (nunca usado nas regras). */
export function acaso(): number {
  semente = (Math.imul(semente, 1664525) + 1013904223) | 0;
  return (semente >>> 0) / 4294967296;
}

/** Partículas com reaproveitamento: as mortas dão lugar às novas. */
export class Particulas {
  max = 700;
  private readonly N = 700;
  private s = new Float32Array(700); private x = new Float32Array(700); private y = new Float32Array(700);
  private vs = new Float32Array(700); private vx = new Float32Array(700); private vy = new Float32Array(700);
  private vida = new Float32Array(700); private total = new Float32Array(700); private tam = new Float32Array(700); private giro = new Float32Array(700);
  private tipo = new Uint8Array(700); private cor = new Uint32Array(700);
  private prox = 0;
  vivas = 0;
  // chuva: caixa que anda com a câmera
  private cx = new Float32Array(260); private cy = new Float32Array(260); private cz = new Float32Array(260);

  constructor() {
    for (let i = 0; i < 260; i++) {
      this.cx[i] = (acaso() - 0.5) * 16;
      this.cy[i] = acaso() * 8;
      this.cz[i] = 2 + acaso() * 24;
    }
  }
  limpar(): void {
    this.vida.fill(0);
  }
  /** `r g b` de 0 a 1 */
  nascer(tipo: number, s: number, x: number, y: number, vs: number, vx: number, vy: number, r = 1, g = 1, b = 1, tam = 1, vida = 1): void {
    const i = this.prox;
    this.prox = (this.prox + 1) % Math.max(1, Math.min(this.N, this.max));
    const j = JEITO[tipo]!;
    this.tipo[i] = tipo; this.s[i] = s; this.x[i] = x; this.y[i] = y; this.vs[i] = vs; this.vx[i] = vx; this.vy[i] = vy;
    this.cor[i] = rgba(r, g, b, 1);
    this.tam[i] = j[5] * tam * (0.7 + acaso() * 0.6);
    this.total[i] = this.vida[i] = j[6] * vida * (0.7 + acaso() * 0.6);
    this.giro[i] = acaso() * 6.28;
  }
  passo(dt: number, molhado: number): void {
    let n = 0;
    for (let i = 0; i < this.max; i++) {
      if (this.vida[i]! <= 0) continue;
      this.vida[i]! -= dt;
      n++;
      const j = JEITO[this.tipo[i]!]!;
      this.vy[i]! -= j[2] * dt;
      const a = Math.exp(-j[3] * dt);
      this.vs[i]! *= a; this.vx[i]! *= a;
      if (j[2] < 0) this.vy[i]! *= a;
      this.s[i]! += this.vs[i]! * dt; this.x[i]! += this.vx[i]! * dt; this.y[i]! += this.vy[i]! * dt;
      if (this.y[i]! < 0.02 && j[2] > 0) {
        this.y[i] = 0.02;
        if (this.tipo[i] === PO.faisca || this.tipo[i] === PO.caco) { this.vy[i]! *= -0.4; this.vs[i]! *= 0.7; }
        else if (this.tipo[i] === PO.folha) this.vy[i] = 0.6 * acaso();
        else this.vida[i]! -= dt * 5;
      }
      this.tam[i]! += j[4] * dt * (this.tipo[i] === PO.poeira && molhado > 0.5 ? 0.4 : 1);
    }
    this.vivas = n;
  }
  desenhar(lote: Lote, est: Estrada, luz: Luz, marcas: Marcas, forca: number): void {
    const f0 = marcas.fig;
    for (let i = 0; i < this.max; i++) {
      const v = this.vida[i]!;
      if (v <= 0 || !est.por(this.s[i]!, this.x[i]!) || est.pZ < 1.5) continue;
      const tp = this.tipo[i]!, j = JEITO[tp]!, f = f0[j[0]]!;
      const X = est.pX, Y = est.pY + this.y[i]!, z = est.pZ;
      const k = v / this.total[i]!;
      const fumaca = tp === PO.poeira || tp === PO.fumaca || tp === PO.cortina || tp === PO.areia || tp === PO.pena;
      const c = this.cor[i]!;
      const r = (c & 255) / 255, g = ((c >> 8) & 255) / 255, b = ((c >> 16) & 255) / 255;
      let a = fumaca ? Math.min(1, (1 - k) * 7) * k * (tp === PO.cortina ? 0.9 : 0.42) : Math.min(1, k * 3) * 0.9;
      a *= forca * limitar((z - 1.6) / 2.4, 0, 1);
      if (a < 0.01) continue;
      lote.g = 1;
      lote.corte = est.pCorte;
      lote.tinta = 0;
      const e = this.tam[i]!;
      if (j[1]) {
        lote.cor = rgba(r, g, b, a);
        lote.mat = rgba(0, TIPO.luz / 255, 0, 1);
        lote.luz = rgba(0, 0, 0, luz.nevoa(z) * 0.5);
        lote.lado = 0;
        // faísca vira risco na direção do movimento
        const vx = this.vx[i]!, vy = this.vy[i]!, m = Math.hypot(vx, vy) || 1;
        const lx = (vx / m) * e * (1 + m * 0.35), ly = (vy / m) * e * (1 + m * 0.35), nx = (-vy / m) * e * 0.5, ny = (vx / m) * e * 0.5;
        lote.quatro(z - 0.05, X - lx - nx, Y - ly - ny, z, X - lx + nx, Y - ly + ny, z, X + lx + nx, Y + ly + ny, z, X + lx - nx, Y + ly - ny, z, f.u0, f.v1, f.u1, f.v1, f.u1, f.v0, f.u0, f.v0, est.pY);
        continue;
      }
      luz.em(this.s[i]!, this.x[i]!, X, Y, z, 0.55);
      lote.cor = rgba(r, g, b, a);
      // poeira contra o sol acende
      const contra = fumaca ? 1 + Math.max(0, luz.sol[2]!) * luz.pal.solCor[0]! * 0.45 : 1;
      lote.luz = luz.cor(contra);
      lote.mat = rgba(0, TIPO.particula / 255, 0, 0);
      lote.lado = rgba(luz.verm, luz.azul, 0, 0);
      const gi = this.giro[i]! + (tp === PO.folha || tp === PO.caco ? v * 7 : 0);
      const cs = Math.cos(gi) * e, sn = Math.sin(gi) * e;
      const ach = tp === PO.folha ? Math.abs(Math.sin(v * 9)) * 0.8 + 0.2 : 1;
      lote.quatro(z - 0.03, X - cs + sn * ach, Y - sn - cs * ach, z, X + cs + sn * ach, Y + sn - cs * ach, z, X + cs - sn * ach, Y + sn + cs * ach, z, X - cs - sn * ach, Y - sn + cs * ach, z, f.u0, f.v1, f.u1, f.v1, f.u1, f.v0, f.u0, f.v0, est.pY);
    }
  }
  /** Riscos de chuva em volta da câmera. */
  chuva(lote: Lote, luz: Luz, dt: number, vel: number, forca: number, qtd: number, liso: { u0: number; v0: number; u1: number; v1: number; t: number }, camAlt: number): void {
    if (forca < 0.02) return;
    const n = Math.floor(Math.min(260, qtd) * forca);
    lote.g = 1;
    lote.corte = -9;
    lote.tinta = 0;
    lote.lado = rgba(luz.verm * 0.4, luz.azul * 0.4, 0, 0);
    lote.mat = rgba(liso.t / 255, TIPO.particula / 255, 0, 0.55);
    const p = luz.pal;
    lote.luz = rgba(p.amb[0]! * 1.1, p.amb[1]! * 1.1, p.amb[2]! * 1.1, 0);
    for (let i = 0; i < n; i++) {
      this.cz[i]! -= vel * dt * 0.75;
      this.cy[i]! -= 13 * dt;
      if (this.cz[i]! < 1.6) { this.cz[i]! += 24; this.cx[i] = (acaso() - 0.5) * 20; }
      if (this.cy[i]! < 0) { this.cy[i]! += 8; this.cx[i] = (acaso() - 0.5) * 20; }
      const X = this.cx[i]!, Y = this.cy[i]! - camAlt, z = this.cz[i]!;
      const dz = Math.min(z - 0.7, vel * 0.022), dy = 0.42;
      const l = 0.0022 + z * 0.00042;
      lote.cor = rgba(0.75, 0.82, 0.92, 0.22 * limitar((z - 1.6) / 4, 0, 1));
      lote.quatro(z, X - l, Y, z - dz, X + l, Y, z - dz, X + l, Y + dy, z, X - l, Y + dy, z, liso.u0, liso.v1, liso.u1, liso.v1, liso.u1, liso.v0, liso.u0, liso.v0, -camAlt);
    }
  }
}
