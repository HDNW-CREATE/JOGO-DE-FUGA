import { Buffer, BufferUsage, Geometry, GlProgram, ImageSource, RenderTarget, Shader, State, TextureSource, UniformGroup, WebGLRenderer, type TEXTURE_FORMATS } from "pixi.js";
import comum from "../shaders/comum.glsl?raw";
import ambiente from "../shaders/ambiente.glsl?raw";

/** Camada fina sobre o PixiJS: abre a tela, cria programas, texturas e alvos de desenho. */
export type Uni = Record<string, { value: Float32Array; type: "vec4<f32>" | "vec3<f32>" | "vec2<f32>" | "f32"; size?: number }>;

export async function abrirTela(tela: HTMLCanvasElement, larg: number, alt: number): Promise<WebGLRenderer> {
  const r = new WebGLRenderer();
  await r.init({
    canvas: tela, width: larg, height: alt, resolution: 1, autoDensity: false, antialias: false, backgroundColor: 0x0b0e0d,
    powerPreference: "high-performance", preferWebGLVersion: 2, gcActive: false, eventMode: "none",
  } as Parameters<WebGLRenderer["init"]>[0]);
  return r;
}

const montar = (s: string): string => s.replace("//#comum", comum).replace("//#ambiente", ambiente);

export function programa(nome: string, vertice: string, fragmento: string): GlProgram {
  return new GlProgram({ name: nome, vertex: montar(vertice), fragment: montar(fragmento) });
}
export function grupo(u: Uni): UniformGroup {
  const g = new UniformGroup(u as never, { isStatic: false });
  return g;
}
export function shader(p: GlProgram, recursos: Record<string, unknown>): Shader {
  return new Shader({ glProgram: p, resources: recursos as never });
}
export function v4(n = 1): { value: Float32Array; type: "vec4<f32>"; size?: number } {
  return n > 1 ? { value: new Float32Array(4 * n), type: "vec4<f32>", size: n } : { value: new Float32Array(4), type: "vec4<f32>" };
}
export function v3(): { value: Float32Array; type: "vec3<f32>" } {
  return { value: new Float32Array(3), type: "vec3<f32>" };
}
export function v2(): { value: Float32Array; type: "vec2<f32>" } {
  return { value: new Float32Array(2), type: "vec2<f32>" };
}

export function estado(mistura: string, profundidade: "nada" | "testa" | "grava"): State {
  const s = new State();
  s.blend = mistura !== "none";
  s.blendMode = mistura as never;
  s.culling = false;
  s.depthTest = profundidade !== "nada";
  s.depthMask = profundidade === "grava";
  return s;
}

/** Modos de mistura próprios: o alfa da cena guarda o que o desfoque pode borrar (1) ou não (0). */
export function misturasProprias(r: WebGLRenderer): void {
  const gl = r.gl;
  const m = (r.state as unknown as { blendModesMap: Record<string, number[]> }).blendModesMap;
  m["fuga-nitido"] = [gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA];
  m["fuga-paisagem"] = [gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE];
}

/** Uma imagem onde se desenha antes de ir para a tela. */
export class Alvo {
  readonly source: TextureSource;
  readonly rt: RenderTarget;
  constructor(readonly width: number, readonly height: number, formato: TEXTURE_FORMATS, profundidade: boolean) {
    this.source = new TextureSource({ width, height, resolution: 1, format: formato, antialias: false, scaleMode: "linear", addressMode: "clamp-to-edge", autoGenerateMipmaps: false });
    this.rt = new RenderTarget({ width, height, resolution: 1, colorTextures: [this.source], depth: profundidade });
  }
  destroy(): void {
    this.rt.destroy();
    this.source.destroy();
  }
}
export function alvo(larg: number, alt: number, formato: TEXTURE_FORMATS, profundidade = false): Alvo {
  return new Alvo(Math.max(2, Math.round(larg)), Math.max(2, Math.round(alt)), formato, profundidade);
}

// ------------------------------------------------------------------ carregar imagens
export interface OpImagem {
  dados?: boolean; // textura de dados: não mistura cor com transparência
  /** a cor já veio multiplicada pela transparência (o navegador ignora o pedido na hora de enviar um ImageBitmap) */
  pronta?: boolean;
  repete?: boolean;
  mips?: boolean;
  aniso?: number;
}
export function fonte(img: ImageBitmap | HTMLCanvasElement, o: OpImagem = {}): TextureSource {
  return new ImageSource({
    resource: img, alphaMode: o.dados ? "no-premultiply-alpha" : o.pronta ? "premultiplied-alpha" : "premultiply-alpha-on-upload", autoGenerateMipmaps: o.mips ?? true,
    addressMode: o.repete ? "repeat" : "clamp-to-edge", scaleMode: "linear", mipmapFilter: "linear", maxAnisotropy: o.aniso ?? 1,
  } as never) as unknown as TextureSource;
}
export function vazia(r = 128, g = 153, b = 0, a = 255): TextureSource {
  const c = document.createElement("canvas");
  c.width = c.height = 2;
  const x = c.getContext("2d")!;
  x.fillStyle = `rgba(${r},${g},${b},${a / 255})`;
  x.fillRect(0, 0, 2, 2);
  return fonte(c, { mips: false });
}

/** Baixa arquivos contando os bytes de verdade, para a barra de progresso ser real. */
export class Carregador {
  baixado = 0;
  total = 0;
  aoAvancar: (p: number) => void = () => undefined;
  constructor(readonly base: string, readonly tamanhos: Record<string, number>) {}
  prever(arquivos: readonly string[]): void {
    for (const a of arquivos) this.total += this.tamanhos[a] ?? 60000;
  }
  async bytes(arquivo: string): Promise<Blob> {
    let erro: unknown;
    for (let t = 0; t < 3; t++) {
      const antes = this.baixado;
      // conexão muda por 15 segundos: desiste desta vez e tenta de novo
      const corte = new AbortController();
      let vigia = setTimeout(() => corte.abort(), 15000);
      try {
        const r = await fetch(this.base + arquivo, { signal: corte.signal });
        if (!r.ok || !r.body) throw new Error(`${arquivo}: ${r.status}`);
        const leitor = r.body.getReader();
        const partes: Uint8Array<ArrayBuffer>[] = [];
        for (;;) {
          const { done, value } = await leitor.read();
          if (done) break;
          clearTimeout(vigia);
          vigia = setTimeout(() => corte.abort(), 15000);
          partes.push(value as Uint8Array<ArrayBuffer>);
          this.baixado += value.length;
          this.aoAvancar(Math.min(1, this.baixado / Math.max(1, this.total)));
        }
        return new Blob(partes, { type: r.headers.get("content-type") ?? "image/webp" });
      } catch (e) {
        erro = e;
        this.baixado = antes;
        await new Promise((ok) => setTimeout(ok, 400 * (t + 1)));
      } finally {
        clearTimeout(vigia);
      }
    }
    throw erro;
  }
  async imagem(arquivo: string, o: OpImagem = {}): Promise<TextureSource> {
    const b = await this.bytes(arquivo);
    return fonte(await createImageBitmap(b, { premultiplyAlpha: o.dados ? "none" : "premultiply", colorSpaceConversion: "none" }), { ...o, pronta: !o.dados });
  }
}

// ------------------------------------------------------------------ geometrias
export function telaCheia(): Geometry {
  return new Geometry({ attributes: { aPos: { buffer: new Buffer({ data: new Float32Array([-1, -1, 3, -1, -1, 3]), usage: BufferUsage.VERTEX | BufferUsage.COPY_DST }), format: "float32x2", stride: 8, offset: 0 } } });
}
