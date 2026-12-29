import { Buffer, BufferUsage, Geometry, type Shader, type State, type WebGLRenderer } from "pixi.js";

/** Um pedaço de atlas: textura, coordenadas e medidas em metros. */
export interface Figura {
  t: number; // número da textura no shader
  u0: number; v0: number; u1: number; v1: number;
  l: number; h: number; // tamanho em metros
  ax: number; ay: number; // ponto de contato com o chão, em metros a partir do canto de baixo à esquerda
  pontos: Record<string, readonly [number, number]>;
}

const PALAVRAS = 11; // 44 bytes por ponta
const QUADRO = PALAVRAS * 4;

export const TIPO = { objeto: 0, luz: 1, particula: 2, folha: 3, carro: 4, lampada: 5, facho: 6 } as const;
export const CHAO = { comum: 0, poca: 1, oleo: 2, lama: 3, sombra: 4, luz: 5, pintura: 6 } as const;

/**
 * Junta todas as figuras de um quadro e desenha de uma vez.
 * Não cria objetos durante a corrida: tudo mora em vetores reservados no começo.
 */
export class Lote {
  readonly max: number;
  private f: Float32Array;
  private u: Uint32Array;
  private saida: Uint32Array;
  private chave: Uint32Array;
  private grupo: Uint8Array;
  private buf: Buffer;
  private geo: Geometry;
  n = 0;
  /** trechos seguidos com o mesmo jeito de desenhar: começo, quantidade, grupo */
  private trechos: Int32Array;
  private nTrechos = 0;
  private op = { geometry: null as unknown as Geometry, shader: null as unknown as Shader, state: null as unknown as State, size: 0, start: 0 };

  // tinta atual: fica valendo até trocar
  cor = 0xffffffff;
  luz = 0x00808080;
  mat = 0;
  lado = 0;
  tinta = 0;
  corte = -9;
  g = 0;

  constructor(max: number, readonly ordena = true) {
    this.max = Math.min(max, 4095);
    const b = new ArrayBuffer(this.max * QUADRO * 4);
    this.f = new Float32Array(b);
    this.u = new Uint32Array(b);
    this.saida = ordena ? new Uint32Array(this.max * QUADRO) : this.u;
    this.chave = new Uint32Array(this.max);
    this.grupo = new Uint8Array(this.max);
    this.trechos = new Int32Array(this.max * 3);
    this.buf = new Buffer({ data: new Float32Array(this.saida.buffer), usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false });
    const idx = new Uint16Array(this.max * 6);
    for (let i = 0; i < this.max; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    const s = PALAVRAS * 4;
    this.geo = new Geometry({
      attributes: {
        aPos: { buffer: this.buf, format: "float32x4", stride: s, offset: 0 },
        aUv: { buffer: this.buf, format: "unorm16x2", stride: s, offset: 16 },
        aCor: { buffer: this.buf, format: "unorm8x4", stride: s, offset: 20 },
        aLuz: { buffer: this.buf, format: "unorm8x4", stride: s, offset: 24 },
        aMat: { buffer: this.buf, format: "unorm8x4", stride: s, offset: 28 },
        aLado: { buffer: this.buf, format: "unorm8x4", stride: s, offset: 32 },
        aTinta: { buffer: this.buf, format: "unorm8x4", stride: s, offset: 36 },
        aCorte: { buffer: this.buf, format: "float32", stride: s, offset: 40 },
      },
      indexBuffer: idx,
    });
    this.op.geometry = this.geo;
  }

  /** empurra para trás o que for desenhado (veículo comprido ao lado do meu carro) */
  ordemMin = -999;

  limpar(): void {
    this.n = 0;
  }

  /** Quatro cantos livres: baixo-esquerda, baixo-direita, alto-direita, alto-esquerda. `z` ordena do longe para o perto. */
  quatro(
    ordem: number,
    x0: number, y0: number, z0: number, x1: number, y1: number, z1: number,
    x2: number, y2: number, z2: number, x3: number, y3: number, z3: number,
    u0: number, v0: number, u1: number, v1: number, u2: number, v2: number, u3: number, v3: number, base: number,
  ): void {
    if (this.n >= this.max) return;
    const i = this.n++;
    let p = i * QUADRO;
    const f = this.f, u = this.u;
    const { cor, luz, mat, lado, tinta, corte } = this;
    f[p] = x0; f[p + 1] = y0; f[p + 2] = z0; f[p + 3] = base; u[p + 4] = empUv(u0, v0); u[p + 5] = cor; u[p + 6] = luz; u[p + 7] = mat; u[p + 8] = lado; u[p + 9] = tinta; f[p + 10] = corte;
    p += PALAVRAS;
    f[p] = x1; f[p + 1] = y1; f[p + 2] = z1; f[p + 3] = base; u[p + 4] = empUv(u1, v1); u[p + 5] = cor; u[p + 6] = luz; u[p + 7] = mat; u[p + 8] = lado; u[p + 9] = tinta; f[p + 10] = corte;
    p += PALAVRAS;
    f[p] = x2; f[p + 1] = y2; f[p + 2] = z2; f[p + 3] = base; u[p + 4] = empUv(u2, v2); u[p + 5] = cor; u[p + 6] = luz; u[p + 7] = mat; u[p + 8] = lado; u[p + 9] = tinta; f[p + 10] = corte;
    p += PALAVRAS;
    f[p] = x3; f[p + 1] = y3; f[p + 2] = z3; f[p + 3] = base; u[p + 4] = empUv(u3, v3); u[p + 5] = cor; u[p + 6] = luz; u[p + 7] = mat; u[p + 8] = lado; u[p + 9] = tinta; f[p + 10] = corte;
    if (ordem < this.ordemMin) ordem = this.ordemMin;
    if (this.ordena) this.chave[i] = (Math.max(0, Math.min(1048575, Math.round((420 - ordem) * 2400))) << 12 | i) >>> 0;
    this.grupo[i] = this.g;
  }
  /** Muda a cor dos dois cantos de cima ou de baixo do último quadro (usado no barro da carroceria). */
  corAltura(baixo: number, alto: number): void {
    const p = (this.n - 1) * QUADRO + 5;
    this.u[p] = baixo;
    this.u[p + PALAVRAS] = baixo;
    this.u[p + PALAVRAS * 2] = alto;
    this.u[p + PALAVRAS * 3] = alto;
  }

  /** Figura em pé, de frente para a câmera. */
  figura(fig: Figura, X: number, Y: number, z: number, esc = 1, espelha = false, giro = 0, base = Y, ordem = z, escX = 1): void {
    const l = fig.l * esc * escX, h = fig.h * esc;
    const xe = (espelha ? -(fig.l - fig.ax) : -fig.ax) * esc * escX;
    const yb = -fig.ay * esc;
    const u0 = espelha ? fig.u1 : fig.u0, u1 = espelha ? fig.u0 : fig.u1;
    if (giro === 0) {
      this.quatro(ordem, X + xe, Y + yb, z, X + xe + l, Y + yb, z, X + xe + l, Y + yb + h, z, X + xe, Y + yb + h, z, u0, fig.v1, u1, fig.v1, u1, fig.v0, u0, fig.v0, base);
      return;
    }
    const c = Math.cos(giro), s = Math.sin(giro);
    const ax = xe, bx = xe + l, ay = yb, by = yb + h;
    this.quatro(
      ordem,
      X + ax * c - ay * s, Y + ax * s + ay * c, z, X + bx * c - ay * s, Y + bx * s + ay * c, z,
      X + bx * c - by * s, Y + bx * s + by * c, z, X + ax * c - by * s, Y + ax * s + by * c, z,
      u0, fig.v1, u1, fig.v1, u1, fig.v0, u0, fig.v0, base,
    );
  }

  /** Ordena, agrupa e manda para a placa de vídeo. */
  fechar(): void {
    const n = this.n;
    if (!n) {
      this.nTrechos = 0;
      return;
    }
    let nt = 0;
    const T = this.trechos;
    if (this.ordena) {
      const k = this.chave.subarray(0, n).sort();
      const a = this.u, b = this.saida;
      let ult = -1;
      for (let i = 0; i < n; i++) {
        const o = (k[i]! & 4095) * QUADRO, d = i * QUADRO;
        for (let j = 0; j < QUADRO; j++) b[d + j] = a[o + j]!;
        const g = this.grupo[k[i]! & 4095]!;
        if (g !== ult) {
          T[nt * 3] = i;
          T[nt * 3 + 2] = g;
          nt++;
          ult = g;
        }
        T[(nt - 1) * 3 + 1] = i + 1 - T[(nt - 1) * 3]!;
      }
    } else {
      T[0] = 0;
      T[1] = n;
      T[2] = 0;
      nt = 1;
    }
    this.nTrechos = nt;
    this.buf.update(n * QUADRO * 4);
  }

  /** `shaders` e `estados` são escolhidos pelo grupo: bit 0 = nítido, bits seguintes = conjunto de texturas. */
  desenhar(r: WebGLRenderer, shaders: readonly Shader[], estados: readonly State[]): void {
    const op = this.op;
    for (let i = 0; i < this.nTrechos; i++) {
      const g = this.trechos[i * 3 + 2]!;
      op.shader = shaders[Math.min(shaders.length - 1, g >> 1)]!;
      op.state = estados[Math.min(estados.length - 1, g & 1)]!;
      op.start = this.trechos[i * 3]! * 6;
      op.size = this.trechos[i * 3 + 1]! * 6;
      r.encoder.draw(op as never);
    }
  }
}

function empUv(u: number, v: number): number {
  return ((v * 65535 + 0.5) << 16 | (u * 65535 + 0.5)) >>> 0;
}
/** Junta quatro números de 0 a 1 em um só (vermelho, verde, azul, alfa). */
export function rgba(r: number, g: number, b: number, a: number): number {
  const c = (n: number) => (n <= 0 ? 0 : n >= 1 ? 255 : (n * 255 + 0.5) | 0);
  return (c(a) << 24 | c(b) << 16 | c(g) << 8 | c(r)) >>> 0;
}
