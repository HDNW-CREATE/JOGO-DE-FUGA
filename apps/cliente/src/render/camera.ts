import { mixar } from "@fuga/regras";

/** Câmera atrás do carro. Medidas em metros e pixels. */
export class Camera {
  s = 0; // posição na pista
  x = 0; // lado
  alt = 0; // altura absoluta
  larg = 1280;
  altTela = 720;
  foco = 720;
  horizonte = 0.36;
  /** 1 = olha para a frente, -1 = olha para trás */
  dir: 1 | -1 = 1;
  giro = 0; // inclinação em radianos
  tremX = 0;
  tremY = 0;
  dist = 6.25;

  porProj(p: Float32Array, reflexo: boolean): void {
    p[0] = (2 * this.foco) / this.larg;
    p[1] = (2 * this.foco) / this.altTela;
    p[2] = 1 - 2 * this.horizonte;
    p[3] = reflexo ? 1 : 0;
  }
  porGiro(g: Float32Array, folga = 1): void {
    g[0] = Math.cos(this.giro);
    g[1] = Math.sin(this.giro);
    g[2] = this.larg / this.altTela;
    g[3] = folga;
  }
  /** posição vertical na tela em -1..1 */
  ndcY(Y: number, z: number): number {
    return (Y * 2 * this.foco) / (this.altTela * z) + 1 - 2 * this.horizonte;
  }
}

/** Aproxima `a` de `b` com velocidade `k` por segundo, igual em qualquer taxa de quadros. */
export function seguir(a: number, b: number, k: number, dt: number): number {
  return mixar(b, a, Math.exp(-k * dt));
}
