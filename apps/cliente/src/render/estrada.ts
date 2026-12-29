import { B } from "@fuga/regras";
import { Buffer, BufferUsage, Geometry, type Shader, type State, type WebGLRenderer } from "pixi.js";
import type { Camera } from "./camera.ts";
import { COLUNAS, type Relevo } from "./relevo.ts";

const T = B.pista.trecho;
const NC = COLUNAS.length;
/** pontos de cada fileira, da esquerda para a direita */
const LADOS = [...COLUNAS].reverse().map((c) => -c).concat([-7, 0, 7], [...COLUNAS]);
const NL = LADOS.length;
const PASSO = 13;
export const Z0 = 1.2;

/**
 * Malha da estrada vista por uma câmera.
 * Cada fileira fica na divisa de um trecho de 5 m; a curva é somada fileira por fileira.
 */
export class Estrada {
  readonly max: number;
  n = 0;
  readonly z: Float32Array;
  readonly X: Float32Array;
  readonly Y: Float32Array;
  readonly rumo: Float32Array;
  /** linha mais alta da estrada até aquela fileira: o que fica atrás dela não aparece */
  readonly corte: Float32Array;
  private v: Float32Array;
  private buf: Buffer;
  private geo: Geometry;
  private k1 = 0;
  relevo!: Relevo;
  private cam!: Camera;

  // resposta de `por`
  pX = 0;
  pY = 0;
  pZ = 0;
  pRumo = 0;
  pCorte = -9;

  constructor(readonly alcance: number) {
    this.max = Math.ceil(alcance / T) + 3;
    const m = this.max;
    this.z = new Float32Array(m);
    this.X = new Float32Array(m);
    this.Y = new Float32Array(m);
    this.rumo = new Float32Array(m);
    this.corte = new Float32Array(m);
    this.v = new Float32Array(m * NL * PASSO);
    this.buf = new Buffer({ data: this.v, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
    // índices do mais longe para o mais perto
    const idx = new Uint16Array((m - 1) * (NL - 1) * 6);
    let p = 0;
    for (let r = m - 2; r >= 0; r--)
      for (let c = 0; c < NL - 1; c++) {
        const a = r * NL + c;
        idx[p++] = a; idx[p++] = a + 1; idx[p++] = a + NL + 1; idx[p++] = a; idx[p++] = a + NL + 1; idx[p++] = a + NL;
      }
    const s = PASSO * 4;
    this.geo = new Geometry({
      attributes: {
        aPos: { buffer: this.buf, format: "float32x3", stride: s, offset: 0 },
        aPista: { buffer: this.buf, format: "float32x2", stride: s, offset: 12 },
        aZona: { buffer: this.buf, format: "float32x4", stride: s, offset: 20 },
        aExtra: { buffer: this.buf, format: "float32x4", stride: s, offset: 36 },
      },
      indexBuffer: idx,
    });
  }

  /** Calcula as fileiras para esta câmera. */
  atualizar(cam: Camera, rel: Relevo): void {
    this.cam = cam;
    this.relevo = rel;
    const p = rel.pista, d = cam.dir;
    const m = this.max;
    let x = -cam.x, th = 0, zAnt = 0;
    // primeira divisa de trecho depois do plano próximo
    this.k1 = d > 0 ? Math.floor((cam.s + Z0) / T) + 1 : Math.ceil((cam.s - Z0) / T) - 1;
    let topo = -9;
    for (let r = 0; r < m; r++) {
      const s = r === 0 ? cam.s + d * Z0 : (this.k1 + d * (r - 1)) * T;
      const z = (s - cam.s) * d;
      const dz = z - zAnt;
      const c = p.curvaEm(d > 0 ? s - 0.01 : s + 0.01);
      x += th * dz + (c * dz * dz) / 2;
      th += c * dz;
      zAnt = z;
      const Y = p.alturaEm(s) - cam.alt;
      this.z[r] = z;
      this.X[r] = x;
      this.Y[r] = Y;
      this.rumo[r] = th;
      this.corte[r] = topo;
      const tela = cam.ndcY(Y, z);
      if (tela > topo) topo = tela;
    }
    this.n = m;
    this.malha(cam);
  }

  private malha(cam: Camera): void {
    const rel = this.relevo, v = this.v, d = cam.dir;
    let p = 0;
    for (let r = 0; r < this.n; r++) {
      const s = cam.s + d * this.z[r]!;
      const f = Math.max(0, s / T);
      const i = Math.min(rel.n - 2, Math.floor(f)), t = f - i;
      const at = rel.atalho[i]! * (1 - t) + rel.atalho[i + 1]! * t;
      const of = rel.oficina[i]! * (1 - t) + rel.oficina[i + 1]! * t;
      const po = rel.ponte[i]!, tu = rel.tunel[i]!;
      const mo = rel.molhado[i]! * (1 - t) + rel.molhado[i + 1]! * t;
      const ci = rel.cidade[i]! * (1 - t) + rel.cidade[i + 1]! * t;
      const X = this.X[r]!, Y = this.Y[r]!, z = this.z[r]!;
      for (let c = 0; c < NL; c++) {
        const lado = LADOS[c]!;
        let h = 0, ing = 0;
        const j = c < NC ? NC - 1 - c : c >= NC + 3 ? c - NC - 3 : -1;
        if (j >= 0) {
          const l = lado > 0 ? 1 : 0;
          h = rel.coluna(i, l, j) * (1 - t) + rel.coluna(i + 1, l, j) * t;
          const h0 = j > 0 ? rel.coluna(i, l, j - 1) : 0;
          const x0 = j > 0 ? COLUNAS[j - 1]! : 7;
          ing = Math.abs(rel.coluna(i, l, j) - h0) / Math.max(1, COLUNAS[j]! - x0);
          if (j < 2) ing = 0;
        }
        v[p] = X + lado; v[p + 1] = Y + h; v[p + 2] = z;
        v[p + 3] = lado; v[p + 4] = s;
        v[p + 5] = at; v[p + 6] = of; v[p + 7] = po; v[p + 8] = tu;
        v[p + 9] = mo; v[p + 10] = ing > 1 ? 1 : ing; v[p + 11] = ci; v[p + 12] = h;
        p += PASSO;
      }
    }
    this.buf.update();
  }

  /** Projeta um ponto da pista no espaço da câmera. Devolve false se estiver fora do alcance. */
  por(s: number, x: number): boolean {
    const cam = this.cam, d = cam.dir;
    const z = (s - cam.s) * d;
    this.pZ = z;
    let r = z <= this.z[0]! ? -1 : d > 0 ? Math.floor(s / T) - this.k1 + 1 : this.k1 - Math.ceil(s / T) + 1;
    if (r >= this.n - 1) return false;
    if (r < 0) {
      this.pX = this.X[0]! + x;
      this.pY = this.relevo.pista.alturaEm(s) - cam.alt;
      this.pRumo = 0;
      this.pCorte = -9;
      return z > 0.3;
    }
    const t = (z - this.z[r]!) / (this.z[r + 1]! - this.z[r]!);
    this.pX = this.X[r]! + (this.X[r + 1]! - this.X[r]!) * t + x;
    this.pY = this.Y[r]! + (this.Y[r + 1]! - this.Y[r]!) * t;
    this.pRumo = this.rumo[r]! + (this.rumo[r + 1]! - this.rumo[r]!) * t;
    this.pCorte = this.corte[r]! - 0.004;
    return true;
  }

  private op = { geometry: null as unknown as Geometry, shader: null as unknown as Shader, state: null as unknown as State };
  desenhar(r: WebGLRenderer, sh: Shader, st: State): void {
    this.op.geometry = this.geo;
    this.op.shader = sh;
    this.op.state = st;
    r.encoder.draw(this.op as never);
  }
}
