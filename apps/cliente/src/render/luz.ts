import type { Paleta } from "./paleta.ts";
import type { Relevo } from "./relevo.ts";
import { rgba } from "./lote.ts";

/** Calcula quanta luz cada objeto recebe. Tudo que é figura passa por aqui. */
export class Luz {
  pal!: Paleta;
  rel!: Relevo;
  // meu farol
  fs = 0; fx = 0; fForca = 0;
  dens = 0.004; exp = 1.5;
  // direção do sol no espaço da câmera
  readonly sol = new Float32Array(3);
  tempo = 0;
  // sirenes e outras luzes: X, Y, z, raio, r, g, b, força
  readonly pontos = new Float32Array(6 * 8);
  nPontos = 0;
  passoPoste = 32;

  // resposta
  r = 0; g = 0; b = 0; n = 0;
  verm = 0; azul = 0; solAqui = 0;

  ponto(X: number, Y: number, z: number, raio: number, r: number, g: number, b: number, f: number): void {
    if (this.nPontos >= 6 || f <= 0.01) return;
    const p = this.nPontos++ * 8;
    const v = this.pontos;
    v[p] = X; v[p + 1] = Y; v[p + 2] = z; v[p + 3] = raio; v[p + 4] = r; v[p + 5] = g; v[p + 6] = b; v[p + 7] = f;
  }
  nevoa(z: number): number {
    return 1 - Math.exp(-Math.pow(Math.max(0, z) * this.dens, this.exp));
  }

  /** `frente` = quanto o objeto olha para a câmera (1 recebe o farol cheio). */
  em(s: number, x: number, X: number, Y: number, z: number, frente = 1): void {
    const p = this.pal;
    const tunel = Math.abs(x) < 9.6 ? this.rel.valor(this.rel.tunel, s) : 0;
    const aberto = 1 - tunel * 0.82;
    // a face virada para a câmera recebe menos sol quando ele está na frente
    const solF = (0.34 + 0.30 * Math.max(0, -this.sol[2]!) + 0.16 * Math.abs(this.sol[0]!)) * aberto;
    let r = p.amb[0]! * aberto + p.solCor[0]! * solF;
    let g = p.amb[1]! * aberto + p.solCor[1]! * solF;
    let b = p.amb[2]! * aberto + p.solCor[2]! * solF;
    this.solAqui = aberto;
    if (tunel > 0) {
      const t = ((s % 10) + 10) % 10 - 5;
      const f = tunel * (0.42 + 0.5 * Math.exp((-t * t) / 9));
      r += f; g += f * 0.72; b += f * 0.4;
    }
    const cid = this.rel.valor(this.rel.cidade, s);
    if (cid > 0.01 && Math.abs(x) < 16) {
      const k = this.passoPoste;
      const t = (((s + k / 2) % k) + k) % k - k / 2;
      const f = cid * p.noite * (0.14 + 0.62 * Math.exp((-t * t) / 120));
      r += f; g += f * 0.74; b += f * 0.42;
    }
    if (this.fForca > 0) {
      const ds = s - this.fs;
      if (ds > 0 && ds < 160) {
        const ab = 1.6 + ds * 0.16, e = (x - this.fx) / ab;
        const f = Math.exp(-e * e) * Math.exp(-ds / 62) * this.fForca * frente * 0.62 * Math.min(1, ds / 6);
        r += f; g += f * 0.96; b += f * 0.86;
      }
    }
    let verm = 0, azul = 0;
    for (let i = 0; i < this.nPontos; i++) {
      const q = i * 8, v = this.pontos;
      const dx = v[q]! - X, dy = v[q + 1]! - Y - 0.8, dz = v[q + 2]! - z;
      const d2 = (dx * dx + dy * dy + dz * dz) / (v[q + 3]! * v[q + 3]!);
      if (d2 > 9) continue;
      const f = (v[q + 7]! / (1 + d2 * 3)) * (1 - d2 / 9);
      if (v[q + 4]! > 0.8 && v[q + 6]! < 0.2 && v[q + 5]! < 0.2) verm += f;
      else if (v[q + 6]! > 0.8 && v[q + 4]! < 0.2) azul += f;
      else { r += v[q + 4]! * f; g += v[q + 5]! * f; b += v[q + 6]! * f; }
    }
    this.verm = verm > 1 ? 1 : verm;
    this.azul = azul > 1 ? 1 : azul;
    this.r = r; this.g = g; this.b = b;
    this.n = this.nevoa(z) * (1 - tunel * 0.7);
  }
  /** luz e neblina já compactadas para o lote */
  cor(mult = 1): number {
    // acima de 1 a luz é comprimida: carro branco no farol não vira um borrão
    const c = (v: number) => (v > 1 ? 1 + (v - 1) * 0.35 : v) * 0.5;
    return rgba(c(this.r * mult), c(this.g * mult), c(this.b * mult), this.n);
  }
}
