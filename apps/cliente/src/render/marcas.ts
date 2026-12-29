import { B, limitar } from "@fuga/regras";
import type { Estrada } from "./estrada.ts";
import type { Figuras } from "./figuras.ts";
import { CHAO, rgba, type Figura, type Lote } from "./lote.ts";
import type { Luz } from "./luz.ts";

const T = B.pista.trecho;

/** Desenha coisas deitadas na pista, dobrando junto com a estrada. */
export class Marcas {
  /** vetor da sombra por metro de altura, em metros de pista (lado, frente) */
  sx = 0;
  sz = 0;
  constructor(readonly fig: Figuras) {}

  /** Mancha de `larg` x `comp` centrada em (s, x), cortada nas divisas de 5 m. */
  mancha(chao: Lote, est: Estrada, luz: Luz, f: Figura, s: number, x: number, larg: number, comp: number, tipo: number, cor: number, alt = 0.012, extra = 0, inverte = false): void {
    const s0 = s - comp / 2, s1 = s + comp / 2;
    let a = s0;
    if (!est.por(s1, x)) return;
    chao.cor = cor;
    chao.mat = rgba(f.t === 0 ? 0 : f.t === 1 ? 1 / 255 : f.t === 2 ? 2 / 255 : 5 / 255, tipo / 255, 0, extra);
    chao.lado = 0;
    const u0 = inverte ? f.u1 : f.u0, u1 = inverte ? f.u0 : f.u1;
    let guarda = 0;
    while (a < s1 - 0.01 && guarda++ < 12) {
      let b = Math.min(s1, (Math.floor(a / T + 0.0005) + 1) * T);
      if (s1 - b < 0.05) b = s1;
      let va = (a - s0) / comp;
      const vb = (b - s0) / comp;
      if (!est.por(b, x)) return;
      const xb = est.pX, yb = est.pY, zb = est.pZ;
      let ok = est.por(a, x);
      let za = est.pZ, xa = est.pX, ya = est.pY;
      const perto = 0.7;
      if (zb > perto + 0.05) {
        if (!ok || za < perto) {
          const t = (perto - za) / (zb - za);
          va += (vb - va) * t;
          xa += (xb - xa) * t; ya += (yb - ya) * t; za = perto;
          ok = true;
        }
        luz.em((a + b) / 2, x, xb, yb, (za + zb) / 2, 0.6);
        chao.luz = luz.cor();
        chao.corte = est.pCorte;
        const v0 = f.v1 + (f.v0 - f.v1) * va, v1 = f.v1 + (f.v0 - f.v1) * vb;
        chao.quatro(za, xa - larg / 2, ya + alt, za, xa + larg / 2, ya + alt, za, xb + larg / 2, yb + alt, zb, xb - larg / 2, yb + alt, zb, u0, v0, u1, v0, u1, v1, u0, v1, ya);
      }
      a = b;
    }
  }

  /** Sombra de um objeto em pé, esticada para o lado contrário do sol. Encosta na base. */
  sombraDe(chao: Lote, est: Estrada, luz: Luz, f: Figura, s: number, x: number, esc: number, espelha: boolean, forca: number): void {
    const h = Math.min(f.h * esc, 11);
    const dx = this.sx * h, ds = this.sz * h;
    const L = Math.hypot(dx, ds) || 1;
    // largura perpendicular ao comprimento da sombra
    const nx = (-ds / L) * f.l * esc * 0.5, ns = (dx / L) * f.l * esc * 0.5;
    const n = 3;
    let xaE = 0, yaE = 0, zaE = 0, xaD = 0, yaD = 0, zaD = 0;
    const u0 = espelha ? f.u1 : f.u0, u1 = espelha ? f.u0 : f.u1;
    chao.lado = 0;
    chao.mat = rgba(f.t === 1 ? 1 / 255 : f.t === 2 ? 2 / 255 : f.t === 5 ? 5 / 255 : 0, CHAO.sombra / 255, 0, 0);
    const relevo = est.relevo;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const cs = s + ds * t, cx = x + dx * t;
      if (!est.por(cs + ns, cx + nx)) return;
      const xE = est.pX, zE = est.pZ, yE = est.pY + relevo.em(cs + ns, cx + nx) + 0.03;
      if (!est.por(cs - ns, cx - nx)) return;
      const xD = est.pX, zD = est.pZ, yD = est.pY + relevo.em(cs - ns, cx - nx) + 0.03;
      if (zE < 0.8 || zD < 0.8) return;
      if (k > 0) {
        const zm = (zE + zD) / 2;
        chao.cor = rgba(1, 1, 1, forca * (1 - 0.55 * (t - 0.5 / n)));
        chao.luz = rgba(0, 0, 0, luz.nevoa(zm));
        chao.corte = -9;
        const v0 = f.v1 + (f.v0 - f.v1) * ((k - 1) / n), v1 = f.v1 + (f.v0 - f.v1) * t;
        chao.quatro(zm, xaE, yaE, zaE, xaD, yaD, zaD, xD, yD, zD, xE, yE, zE, u0, v0, u1, v0, u1, v1, u0, v1, 0);
      }
      xaE = xE; yaE = yE; zaE = zE; xaD = xD; yaD = yD; zaD = zD;
    }
  }

  /** Sombra de contato embaixo de carro, cone, barreira ou árvore. */
  contato(chao: Lote, est: Estrada, luz: Luz, s: number, x: number, larg: number, comp: number, forca: number, y = 0): void {
    if (forca < 0.02) return;
    const f = this.fig[larg > 1.4 ? "sombraq" : "sombra"]!;
    const k = 1 / (1 + y * 0.9);
    this.mancha(chao, est, luz, f, s, x, larg * (1 + y * 0.2), comp * (1 + y * 0.2), CHAO.sombra, rgba(1, 1, 1, limitar(forca * k, 0, 1)), 0.014);
  }
}
