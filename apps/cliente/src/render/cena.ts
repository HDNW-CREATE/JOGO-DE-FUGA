import { B, limitar, mixar, suave, type Evento, type Mundo, type Pista, type Veiculo } from "@fuga/regras";
import type { Geometry, Shader, State, TextureSource, UniformGroup, WebGLRenderer } from "pixi.js";
import ceuF from "../shaders/ceu.frag?raw";
import chaoF from "../shaders/chao.frag?raw";
import clarosF from "../shaders/claros.frag?raw";
import desfoqueF from "../shaders/desfoque.frag?raw";
import estradaF from "../shaders/estrada.frag?raw";
import estradaV from "../shaders/estrada.vert?raw";
import finalF from "../shaders/final.frag?raw";
import quadV from "../shaders/quad.vert?raw";
import spriteF from "../shaders/sprite.frag?raw";
import telaV from "../shaders/tela.vert?raw";
import { Camera, seguir } from "./camera.ts";
import { Carros, Garagem, TRAS, piscada, type CarroVisto } from "./carros.ts";
import { Cenario } from "./cenario.ts";
import { Estrada } from "./estrada.ts";
import { montarFiguras, montarMarcas, type DadosSprites, type DadosTexturas, type Figuras } from "./figuras.ts";
import { Carregador, abrirTela, alvo, type Alvo, estado, fonte, grupo, misturasProprias, programa, shader, telaCheia, v2, v3, v4, vazia } from "./gl.ts";
import { CHAO, Lote, TIPO, rgba } from "./lote.ts";
import { Luz } from "./luz.ts";
import { Marcas } from "./marcas.ts";
import { Objetos, type Mira } from "./objetos.ts";
import { CAMADAS, FUNDOS, Paleta } from "./paleta.ts";
import { PO, Particulas, acaso } from "./particulas.ts";
import { desenharPlacas } from "./placas.ts";
import { Relevo } from "./relevo.ts";
import { Tecnicas } from "./tecnicas.ts";

export interface OpCena {
  celular: boolean;
  distancia: number;
  altura: number;
  opcaoCamera: number; // multiplicador: perto, normal ou longe
  tremor: boolean;
  menosMovimento: boolean;
  sireneFixa: boolean;
  cores: [number, number, number][];
  resolucao: number; // teto da densidade de pixels
}
export interface Quadro {
  mundo: Mundo;
  eu: Veiculo;
  alfa: number; // quanto falta para o próximo passo da física
  dt: number;
  tempo: number;
  olharTras: boolean;
  mira: readonly Mira[];
  desvioS: number; // correção da rede ainda não absorvida
  desvioX: number;
  guiaX: number; // melhor caminho (item Reflexo no online) ou -99
}

/** Maestro do desenho: prepara a cena uma vez por quadro e chama os passes na ordem. */
export class Cena {
  r!: WebGLRenderer;
  readonly tec = new Tecnicas();
  readonly cam = new Camera();
  readonly camR = new Camera();
  readonly garagem = new Garagem();
  readonly po = new Particulas();
  readonly pal = new Paleta();
  op!: OpCena;
  /** resolução interna, de 0,5 a 1 */
  escala = 1;
  quadros = 0;
  mostrarRetro = true;
  /** menu com a foto do carro na frente: a estrada corre sem os carros da corrida */
  semCarros = false;

  private luz = new Luz();
  private estrada = new Estrada(400);
  private estradaR = new Estrada(150);
  private lote = new Lote(2600);
  private chao = new Lote(1100, false);
  private loteR = new Lote(420);
  private chaoR = new Lote(160, false);
  private figs!: Figuras;
  private marcas!: Marcas;
  private carros!: Carros;
  private objetos!: Objetos;
  private rel!: Relevo;
  private cen!: Cenario;
  private pista: Pista | null = null;
  private texturas!: DadosTexturas;
  private tex: Record<string, TextureSource> = {};
  private fundos: TextureSource[] = [];

  // alvos de desenho
  private rCena!: Alvo; private rReflexo!: Alvo; private rBorrado!: Alvo;
  private rB1!: Alvo; private rB2!: Alvo; private rRetro!: Alvo;
  private w = 0; private h = 0;

  // programas
  private sEstrada!: Shader; private sSprite: Shader[] = []; private sChao!: Shader; private sCeu!: Shader; private sDesf!: Shader; private sClaros!: Shader; private sFinal!: Shader;
  private gVista!: UniformGroup; private gAmb!: UniformGroup; private gEst!: UniformGroup; private gCeu!: UniformGroup; private gRef!: UniformGroup; private gDesf!: UniformGroup; private gClaros!: UniformGroup; private gFinal!: UniformGroup; private gTela!: UniformGroup;
  private cheia!: Geometry;
  private eGrava!: State; private eTesta!: State[]; private eChao!: State; private eNada!: State; private eReflexo!: State[];

  // estado da câmera
  private altSuave = 0; private nitro = 0; private trem = 0; private tremF = 0; private giro = 0; private camX = 0; private novo = true;
  private barroTela = 0; private danoTela = 0; private relampago = 0; private tRelampago = 9; private giroCeu = 0;
  private riscos = new Float32Array(48 * 5); private iRisco = 0; private riscando = new Map<number, number>();
  private acum = new Map<number, number>();
  private pisca = { v: 0, a: 0 };
  /** onde o carro está na tela, em 0..1 (usado pela interface) */
  carroTela = { x: 0.5, y: 0.8, larg: 0.18 };
  reflexoAtivo = false;

  // ------------------------------------------------------------------ carregar
  async abrir(tela: HTMLCanvasElement, op: OpCena, car: Carregador): Promise<void> {
    this.op = op;
    const A = "img/atlas/", C = "img/chao/";
    const atlas = ["natureza", "objetos", "transito", "cupe-corpo", "cupe-extra", "cupe-vistas", "viatura-corpo", "viatura-extra", "viatura-vistas"];
    const aux = ["transito", "cupe-corpo", "cupe-vistas", "viatura-corpo", "viatura-vistas"];
    const arquivos = [...atlas.map((a) => `${A}${a}.webp`), ...aux.map((a) => `${A}${a}-aux.webp`), `${C}ruido.webp`, `${C}asfalto.webp`, `${C}chao.webp`, `${C}marcas.webp`, ...FUNDOS.map((f) => `${C}fundo-${f}.webp`), `${A}sprites.json`, `${C}texturas.json`];
    car.prever(arquivos);
    this.r = await abrirTela(tela, 640, 360);
    const jsonDe = async <T>(a: string): Promise<T> => JSON.parse(await (await car.bytes(a)).text()) as T;
    const [sp, tx] = await Promise.all([jsonDe<DadosSprites>(`${A}sprites.json`), jsonDe<DadosTexturas>(`${C}texturas.json`)]);
    this.texturas = tx;
    const aniso = op.celular ? 2 : 8;
    const pares: [string, Promise<TextureSource>][] = [
      ...atlas.map((a): [string, Promise<TextureSource>] => [a, car.imagem(`${A}${a}.webp`)]),
      ...aux.map((a): [string, Promise<TextureSource>] => [a + "-aux", car.imagem(`${A}${a}-aux.webp`, { dados: true })]),
      ["ruido", car.imagem(`${C}ruido.webp`, { dados: true, repete: true, aniso: 2 })],
      ["asfalto", car.imagem(`${C}asfalto.webp`, { dados: true, repete: true, aniso })],
      ["chao", car.imagem(`${C}chao.webp`, { dados: true, repete: true, aniso })],
      ["marcas", car.imagem(`${C}marcas.webp`, { aniso })],
      ...FUNDOS.map((f): [string, Promise<TextureSource>] => ["fundo-" + f, car.imagem(`${C}fundo-${f}.webp`)]),
    ];
    for (const [n, p] of pares) this.tex[n] = await p;
    this.fundos = FUNDOS.map((f) => this.tex["fundo-" + f]!);
    const placas = desenharPlacas();
    this.tex["placas"] = fonte(placas.tela, { aniso });
    this.figs = montarFiguras(sp, placas.fig);
    this.marcas = new Marcas({ ...montarMarcas(tx) });
    this.carros = new Carros(this.figs, this.marcas);
    this.carros.cores = op.cores;
    this.objetos = new Objetos(this.figs, this.marcas, this.carros);
    this.montar();
  }
  /** Imagens dos carros em 768 px: só entram em telas de alta resolução. */
  async carregarGrandes(car: Carregador): Promise<void> {
    if (this.sSprite.length > 1) return;
    const nomes = ["cupe-grande1", "cupe-grande2", "viatura-grande1", "viatura-grande2"];
    const t = await Promise.all(nomes.flatMap((n) => [car.imagem(`img/atlas/${n}.webp`), car.imagem(`img/atlas/${n}-aux.webp`, { dados: true })]));
    for (let i = 0; i < 4; i++) this.sSprite.push(this.novoSprite(t[i * 2]!, t[i * 2 + 1]!));
    this.carros.grande = true;
  }

  private novoSprite(t3: TextureSource, a3: TextureSource): Shader {
    const T = this.tex;
    return shader(this.pSprite, {
      vista: this.gVista, amb: this.gAmb, ref: this.gRef,
      uT0: T["marcas"], uT1: T["natureza"], uT2: T["objetos"], uT3: t3, uT4: T["viatura-corpo"], uT5: T["placas"], uT6: T["cupe-vistas"], uT7: T["viatura-vistas"],
      uT8: T["cupe-extra"], uT9: T["transito"], uT10: T["viatura-extra"], uA3: a3, uA4: T["viatura-corpo-aux"], uA6: T["cupe-vistas-aux"], uA7: T["viatura-vistas-aux"], uA9: T["transito-aux"],
    });
  }
  private pSprite!: ReturnType<typeof programa>;

  private montar(): void {
    misturasProprias(this.r);
    this.cheia = telaCheia();
    this.gVista = grupo({ uProj: v4(), uGiro: v4(), uTremor: v2() });
    this.gAmb = grupo({ uSolCor: v3(), uSolDir: v3(), uAmb: v3(), uNevoaCor: v3(), uNevoa: v4(), uTec1: v4(), uTec2: v4() });
    this.gRef = grupo({ uReflexoCfg: v4() });
    this.gTela = grupo({ uTela2: v4() });
    this.gEst = grupo({ uCarro: v4(), uLuzPos: v4(6), uLuzCor: v4(6), uFeixe: v4(4), uGramaA: v3(), uGramaB: v3(), uTerraCor: v3(), uRochaCor: v3(), uCidade: v4() });
    this.gCeu = grupo({ uCeu: v4(), uCeu2: v4(), uAlto: v3(), uMeio: v3(), uBaixo: v3(), uSolPos: v4(), uNuvem: v4(), uNuvemCor: v3(), uCamA: v4(3), uCamB: v4(3), uTintaA: v4(3), uTintaB: v4(3), uTamA: v2(), uTamB: v2(), uGiroTela: v2() });
    this.gDesf = grupo({ uBorrao: v4() });
    this.gClaros = grupo({ uPasso: v4() });
    this.gFinal = grupo({ uGrade: v4(), uEfeito: v4(), uTela3: v4(), uRetroRet: v4(), uPixel: v4(), uSombraCor: v3(), uLuzCor2: v3() });
    const T = this.tex, nada = vazia(0, 0, 0, 0);
    this.sEstrada = shader(programa("estrada", estradaV, estradaF), { vista: this.gVista, amb: this.gAmb, est: this.gEst, tela: this.gTela, uRuido: T["ruido"], uAsfalto: T["asfalto"], uChao: T["chao"], uReflexo: nada });
    this.pSprite = programa("figura", quadV, spriteF);
    this.sSprite = [this.novoSprite(T["cupe-corpo"]!, T["cupe-corpo-aux"]!)];
    this.sChao = shader(programa("chao", quadV, chaoF), { vista: this.gVista, amb: this.gAmb, tela: this.gTela, uT0: T["marcas"], uT1: T["natureza"], uT2: T["objetos"], uT5: T["placas"], uRuido: T["ruido"], uReflexo: nada });
    this.sCeu = shader(programa("ceu", telaV, ceuF), { amb: this.gAmb, ceu: this.gCeu, uRuido: T["ruido"], uFundoA: this.fundos[0], uFundoB: this.fundos[1] });
    this.sDesf = shader(programa("desfoque", telaV, desfoqueF), { g: this.gDesf, uCena: nada });
    this.sClaros = shader(programa("claros", telaV, clarosF), { g: this.gClaros, uCena: nada });
    this.sFinal = shader(programa("final", telaV, finalF), { g: this.gFinal, uCena: nada, uBrilho: nada, uRetro: nada, uRuido: T["ruido"] });
    this.eGrava = estado("none", "grava");
    this.eTesta = [estado("fuga-paisagem", "testa"), estado("fuga-nitido", "testa")];
    this.eChao = estado("fuga-paisagem", "testa");
    this.eNada = estado("none", "nada");
    this.eReflexo = [estado("normal", "nada")];
  }

  /** Ajusta os alvos ao tamanho da tela. `larg` e `alt` em pontos da página. */
  medir(larg: number, alt: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, this.op.resolucao);
    const W = Math.max(320, Math.round(larg * dpr)), H = Math.max(180, Math.round(alt * dpr));
    if (this.r.canvas.width !== W || this.r.canvas.height !== H) this.r.resize(W, H, 1);
    const w = Math.round((W * this.escala) / 2) * 2, h = Math.round((H * this.escala) / 2) * 2;
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    const velhos = [this.rCena, this.rReflexo, this.rBorrado, this.rB1, this.rB2, this.rRetro];
    const f = this.r.context.extensions.colorBufferFloat ? "rgba16float" : "rgba8unorm";
    this.rCena = alvo(w, h, f, true);
    this.rBorrado = alvo(w, h, f);
    const k = this.op.celular ? 3 : 2.5;
    this.rReflexo = alvo(w / k, h / k, f);
    this.rB1 = alvo(w / 4, h / 4, f);
    this.rB2 = alvo(w / 4, h / 4, f);
    const rw = Math.min(640, W * 0.26);
    this.rRetro = alvo(rw, rw * ((H * 0.09) / (W * 0.26)), f, true);
    this.sEstrada.resources["uReflexo"] = this.rReflexo.source;
    this.sChao.resources["uReflexo"] = this.rReflexo.source;
    this.sDesf.resources["uCena"] = this.rCena.source;
    this.sFinal.resources["uBrilho"] = this.rB1.source;
    this.sFinal.resources["uRetro"] = this.rRetro.source;
    this.sClaros.resources["uCena"] = this.rCena.source;
    this.sFinal.resources["uCena"] = this.rCena.source;
    for (const t of velhos) t?.destroy(); // só depois de ninguém mais usar
  }

  /** Prepara uma pista nova. */
  novaPista(p: Pista): void {
    if (this.pista === p) return;
    this.pista = p;
    this.rel = new Relevo(p);
    this.cen = new Cenario(p, this.rel, this.figs);
    this.recomecar();
  }
  recomecar(): void {
    this.garagem.por.clear();
    this.po.limpar();
    this.riscos.fill(0);
    this.riscando.clear();
    this.acum.clear();
    this.novo = true;
    this.trem = this.barroTela = this.danoTela = 0;
  }

  // ------------------------------------------------------------------ eventos das regras
  /** Transforma acontecimentos das regras em faíscas, respingos e tremores. */
  evento(e: Evento, euId: number, m: Mundo): void {
    const v = m.veiculo(e.v);
    const c = this.garagem.por.get(e.v);
    const eu = e.v === euId;
    const po = this.po;
    const vs = v?.v ?? 30;
    const faiscas = (n: number, s: number, x: number, y: number, f = 1) => {
      for (let i = 0; i < n; i++) po.nascer(PO.faisca, s, x, y + acaso() * 0.4, vs * (0.55 + acaso() * 0.4), (acaso() - 0.5) * 9 * f, 1 + acaso() * 4.5, 1, 0.55 + acaso() * 0.35, 0.18);
    };
    const cacos = (n: number, s: number, x: number, r: number, g: number, b: number, t = 1) => {
      for (let i = 0; i < n; i++) po.nascer(PO.caco, s + acaso(), x + (acaso() - 0.5) * 1.5, 0.4 + acaso() * 0.6, vs * (0.6 + acaso() * 0.6), (acaso() - 0.5) * 8, 2 + acaso() * 4, r, g, b, t);
    };
    const treme = (f: number) => {
      if (eu) {
        this.trem = 0.25;
        this.tremF = Math.max(this.tremF * (this.trem / 0.25), f);
      }
    };
    switch (e.t) {
      case "batida": {
        const f = limitar(Math.abs(e.b) / 14, 0.15, 1);
        faiscas(Math.round(6 + f * 16), e.s, e.x, 0.55);
        if (f > 0.35) cacos(5, e.s, e.x, 0.8, 0.8, 0.85, 0.6);
        c?.bater(0.6 * f);
        this.garagem.por.get(e.a)?.bater(0.5 * f);
        if (eu || e.a === euId) {
          this.trem = 0.25;
          this.tremF = Math.max(this.tremF, 0.35 + f * 0.65);
        }
        break;
      }
      case "raspar": if (acaso() < 0.5) faiscas(2, e.s - 1.5 + acaso() * 3, e.x, 0.5, 0.5); break;
      case "transito": faiscas(14, e.s - 1, e.x, 0.6); cacos(9, e.s - 1.5, e.x, 0.75, 0.8, 0.85, 0.7); cacos(4, e.s - 1.5, e.x, 0.9, 0.2, 0.1, 0.7); treme(0.9); c?.bater(0.8); break;
      case "barreira": cacos(10, e.s, e.x, 0.75, 0.72, 0.68, 1.2); faiscas(12, e.s, e.x, 0.6); treme(1); c?.bater(1); this.poeirada(e.s, e.x, 8, 0.7, 0.66, 0.6); break;
      case "cavalete": cacos(12, e.s, e.x, 0.95, 0.55, 0.1, 1.5); treme(0.6); break;
      case "bloqueio": faiscas(20, e.s, e.x, 0.6); cacos(12, e.s, e.x, 0.6, 0.65, 0.7); treme(1); c?.bater(1); break;
      case "cone": cacos(4, e.s, e.x, 1, 0.42, 0.08, 1.6); treme(0.18); break;
      case "tronco": cacos(12, e.s, e.x, 0.42, 0.28, 0.16, 1.4); treme(0.9); c?.bater(0.9); break;
      case "pedra": cacos(10, e.s, e.x, 0.5, 0.46, 0.42, 1.4); this.poeirada(e.s, e.x, 8, 0.62, 0.52, 0.42); treme(0.9); break;
      case "caixa": cacos(14, e.s, e.x, 0.70, 0.52, 0.30, 1.5); treme(0.45); break;
      case "caixaCaiu": this.poeirada(e.s, e.x, 4, 0.7, 0.62, 0.5); break;
      case "buraco": treme(0.5); c?.bater(1.1); faiscas(5, e.s, e.x, 0.15); break;
      case "pouso": treme(limitar(e.a / 70, 0.15, 0.9)); c?.bater(limitar(e.a / 50, 0.2, 1.5)); this.poeirada(e.s, e.x, 7, 0.62, 0.55, 0.48); if (e.a > 45) faiscas(8, e.s, e.x, 0.15); break;
      case "pregos": cacos(8, e.s, e.x, 0.1, 0.1, 0.1, 1); faiscas(12, e.s, e.x, 0.1); treme(0.5); break;
      case "destruido": faiscas(26, e.s, e.x, 0.8); cacos(16, e.s, e.x, 0.3, 0.3, 0.32, 1.3); for (let i = 0; i < 14; i++) po.nascer(PO.fumaca, e.s + acaso() * 2, e.x + acaso() - 0.5, 0.7, vs * 0.4, (acaso() - 0.5) * 3, 1.4, 0.18, 0.18, 0.18, 1.8, 1.8); break;
      case "escudo": faiscas(10, e.s, e.x, 0.9); break;
      case "oficina": case "reparou": for (let i = 0; i < 10; i++) po.nascer(PO.faisca, e.s, e.x + (acaso() - 0.5) * 2, 0.3, vs, (acaso() - 0.5) * 2, 3, 0.3, 1, 0.5); break;
      case "itemApagado": break;
      case "ficha": for (let i = 0; i < 5; i++) po.nascer(PO.faisca, e.s, e.x, 0.8, vs * 0.9, (acaso() - 0.5) * 4, 2 + acaso() * 2, 0.3, 1, 0.55); break;
      case "item": for (let i = 0; i < 10; i++) po.nascer(PO.faisca, e.s, e.x, 0.9, vs * 0.9, (acaso() - 0.5) * 6, 2 + acaso() * 3, 1, 0.8, 0.2); break;
      default: break;
    }
  }
  private poeirada(s: number, x: number, n: number, r: number, g: number, b: number): void {
    for (let i = 0; i < n; i++) this.po.nascer(PO.poeira, s + (acaso() - 0.5) * 2, x + (acaso() - 0.5) * 2, 0.15, 8 + acaso() * 12, (acaso() - 0.5) * 5, 0.8 + acaso(), r, g, b, 1.4);
  }

  /** O que sai das rodas a cada instante, conforme o chão. */
  private rodas(c: CarroVisto, m: Mundo, dt: number, eu: boolean): void {
    const v = c.v, po = this.po;
    if (!v.ativo || v.v < 6 && v.tFumaca <= 0) return;
    const molhado = m.pista.molhado(c.s);
    let taxa = 0, tipo: number = PO.poeira, r = 0.6, g = 0.5, b = 0.4, sobe = 1, tam = 1;
    const vel = limitar(v.v / 55, 0, 1.2);
    const t = this.pal.terra;
    switch (v.superficie) {
      case 1: taxa = 46 * vel * (1 - molhado * 0.7); r = t[0]! * 1.5; g = t[1]! * 1.55; b = t[2]! * 1.6; tam = 1.2; break;
      case 2: tipo = PO.lama; taxa = 95 * vel; r = 0.30; g = 0.18; b = 0.10; sobe = 3.4; break;
      case 3: tipo = PO.agua; taxa = 120 * vel; r = 0.75; g = 0.82; b = 0.90; sobe = 3.6; tam = 1.3; break;
      case 4: taxa = 60 * vel; tipo = PO.areia; r = 0.80; g = 0.66; b = 0.44; break;
      case 5: tipo = PO.folha; taxa = 34 * vel; r = 0.32; g = 0.42; b = 0.14; sobe = 2.6; tam = 1.4; break;
      case 0: if (molhado > 0.3) { tipo = PO.areia; taxa = 34 * vel * molhado; r = 0.62; g = 0.68; b = 0.74; tam = 1.0; sobe = 0.7; } break;
      default: break;
    }
    if (!eu) taxa *= 0.5;
    if (this.op.celular) taxa *= 0.5;
    const k = (this.acum.get(v.id) ?? 0) + taxa * dt;
    const n = Math.min(6, Math.floor(k));
    this.acum.set(v.id, k - n);
    const s = c.s - TRAS;
    for (let i = 0; i < n; i++) {
      const lado = acaso() < 0.5 ? -1 : 1;
      po.nascer(tipo, s - 0.2 - acaso() * 0.5, c.x + lado * (0.72 + acaso() * 0.3), 0.08, v.v * (0.35 + acaso() * 0.35), lado * (0.6 + acaso() * 2.4) * (sobe > 2 ? 1.5 : 1), (0.3 + acaso()) * sobe * vel, r, g, b, tam);
    }
    if (v.tFumaca > 0) {
      const q = this.op.celular ? 1 : 2;
      for (let i = 0; i < q; i++) if (acaso() < dt * 60) po.nascer(PO.cortina, s - 1 - acaso() * 3, c.x + (acaso() - 0.5) * 2.4, 0.4 + acaso() * 0.6, v.v * 0.12, (acaso() - 0.5) * 2.4, 0.4, 0.62, 0.63, 0.65, 1.5);
    }
    // pneu cantando e fumaça de motor danificado
    const canta = (v.tRodopio > 0 || v.tPregos > 0 || (v.freando > 0.6 && v.v > 14)) && v.y < 0.05 && molhado < 0.5;
    if (canta && acaso() < dt * 40) po.nascer(PO.fumaca, s, c.x + (acaso() < 0.5 ? -0.8 : 0.8), 0.12, v.v * 0.3, (acaso() - 0.5) * 2, 0.5, 0.72, 0.72, 0.72, 0.9, 0.8);
    if (v.resist < v.dados.resistencia * 0.34 && acaso() < dt * 16) po.nascer(PO.fumaca, c.s + 1.4, c.x, 0.95, v.v * 0.45, (acaso() - 0.5) * 1.4, 1.1, 0.22, 0.22, 0.22, 1);
    if (v.tPregos > 0 && acaso() < dt * 24) po.nascer(PO.faisca, s, c.x + (acaso() < 0.5 ? -0.8 : 0.8), 0.06, v.v * 0.7, (acaso() - 0.5) * 3, 1 + acaso() * 2, 1, 0.7, 0.2);
    // marcas de pneu na pista
    const ini = this.riscando.get(v.id);
    if (canta) {
      if (ini === undefined) this.riscando.set(v.id, s);
      else if (s - ini > 2.4) {
        const j = (this.iRisco++ % 48) * 5;
        this.riscos.set([ini, s, c.x, 7, v.tRodopio > 0 ? 1 : 0], j);
        this.riscando.set(v.id, s);
      }
    } else if (ini !== undefined) this.riscando.delete(v.id);
  }

  // ------------------------------------------------------------------ um quadro
  desenhar(q: Quadro): void {
    const { mundo: m, dt, tempo } = q;
    this.novaPista(m.pista);
    this.garagem.atualizar(m, q.alfa, dt);
    const c = this.garagem.por.get(q.eu.id);
    if (!c) return;
    this.quadros++;
    c.s += q.desvioS;
    c.x += q.desvioX;
    this.carros.sireneFixa = this.op.sireneFixa;
    this.camera(q, c, dt);
    this.pal.atualizar(m.pista, c.s);
    this.ambiente(m, c, tempo, dt);
    const est = this.estrada, cam = this.cam;
    est.atualizar(cam, this.rel);
    this.luzes(m, est, tempo, c);
    const f = m.fugitivo;
    const cf = f ? this.garagem.por.get(f.id) : undefined;

    // partículas
    const fPo = this.tec.de("particulas");
    this.po.max = this.tetoParticulas;
    if (fPo > 0 && !this.semCarros) {
      for (const x of this.garagem.por.values()) this.rodas(x, m, dt, x === c);
      this.soltas(c, dt);
    }
    this.po.passo(dt, m.pista.molhado(c.s));

    // monta os lotes
    const lote = this.lote, chao = this.chao, luz = this.luz;
    lote.limpar();
    chao.limpar();
    const oc = this.tec.de("oclusao"), so = this.tec.de("sombras") * this.forcaSombra();
    this.sombraVetor(cam.dir);
    const s0 = cam.dir > 0 ? cam.s + 0.5 : cam.s - 340, s1 = cam.dir > 0 ? cam.s + 372 : cam.s - 0.5;
    this.riscosNoChao(chao, est, dt);
    this.cen.desenhar(lote, chao, this.marcas, est, luz, cam.s, cam.dir, 372, tempo, this.op.celular ? 0.7 : 1, so, this.op.menosMovimento ? 0 : 1);
    this.objetos.desenhar(lote, chao, est, luz, this.rel, m, q.eu, tempo, s0, s1, oc, so);
    this.objetos.funcoes(lote, chao, est, luz, m, q.eu, tempo, q.mira, this.tec.de("volumetrica"), cf?.x ?? 0, cf?.s ?? 0);
    const deFrente = cam.dir < 0;
    this.carros.meuZ = !deFrente && est.por(c.s - TRAS, c.x) ? est.pZ : -1;
    this.carros.meuX = c.x;
    for (const t of m.carros) {
      const d = (t.s - cam.s) * cam.dir;
      if (d > 0.5 && d < 372) this.carros.transito(lote, chao, est, luz, t, q.alfa, tempo, deFrente, so, oc, false);
      lote.ordemMin = -999;
    }
    if (!this.semCarros) for (const x of this.garagem.por.values()) {
      const d = (x.s - cam.s) * cam.dir;
      if (d > 0.5 && d < 380) this.carros.carro(lote, chao, est, luz, x, tempo, x === c, deFrente, so, oc);
      lote.ordemMin = -999;
    }
    if (m.fugitivo && m.fugitivo.tIsca > 0 && !q.eu.fug && cf) this.iscaNaPista(lote, est, cf, tempo);
    this.po.desenhar(lote, est, luz, this.marcas, fPo);
    this.volumes(lote, est, c, tempo);
    const chuva = this.chuvaEm(c.s);
    if (fPo > 0) this.po.chuva(lote, luz, dt, q.eu.v, chuva * fPo, this.op.celular ? 110 : 240, this.figs["liso"]!, this.alturaCam);
    lote.fechar();
    chao.fechar();
    est.por(c.s - TRAS, c.x);
    this.carroTela.x = 0.5 + (est.pX * cam.foco) / est.pZ / cam.larg;
    this.carroTela.y = cam.horizonte - (est.pY * cam.foco) / est.pZ / cam.altTela;
    this.carroTela.larg = (1.98 * cam.foco) / Math.max(1, est.pZ) / cam.larg;

    this.passes(q, c, chuva);
  }

  tetoParticulas = 700;
  private alturaCam = 3.2;

  private camera(q: Quadro, c: CarroVisto, dt: number): void {
    const cam = this.cam, op = this.op, p = q.mundo.pista;
    cam.larg = this.w;
    cam.altTela = this.h;
    // em telas estreitas o carro não pode ocupar mais que o combinado
    const prop = this.w / this.h;
    const movimento = op.menosMovimento ? 0 : 1;
    this.nitro = seguir(this.nitro, c.nitro, 3.2, dt);
    const dist = op.distancia * op.opcaoCamera * (1 + (6.9 / 6.25 - 1) * this.nitro);
    cam.dist = dist;
    cam.foco = this.h * (1 - 0.08 * this.nitro) * (prop < 1.5 ? prop / 1.5 : 1);
    const alt = op.altura * (0.55 + 0.45 * op.opcaoCamera);
    this.alturaCam = alt;
    const alvoAlt = p.alturaEm(c.s - TRAS) + c.y * 0.35;
    this.altSuave = this.novo ? alvoAlt : seguir(this.altSuave, alvoAlt, 16, dt);
    const alvoX = c.x * 0.85;
    this.camX = this.novo ? alvoX : seguir(this.camX, alvoX, 18, dt);
    cam.dir = q.olharTras ? -1 : 1;
    cam.s = q.olharTras ? c.s + 1.9 + dist : c.s - TRAS - dist;
    cam.x = this.camX;
    cam.alt = Math.max(this.altSuave + alt, p.alturaEm(cam.s) + 1.1);
    const alvoGiro = limitar(p.curvaEm(c.s + 12) * 7.5 + c.volante * 0.005, -0.026, 0.026) * movimento * cam.dir;
    this.giro = this.novo ? 0 : seguir(this.giro, alvoGiro, 3.5, dt);
    cam.giro = -this.giro;
    // tremor de batida: no máximo 0,25 s
    this.trem = Math.max(0, this.trem - dt);
    if (this.trem <= 0) this.tremF = 0;
    const f = op.tremor && movimento ? (this.trem / 0.25) * this.tremF * 0.022 : 0;
    cam.tremX = Math.sin(q.tempo * 83) * f * 0.7;
    cam.tremY = Math.cos(q.tempo * 71) * f;
    // terra e buraco fazem a câmera vibrar de leve
    if (movimento && op.tremor && q.eu.superficie >= 1 && q.eu.superficie <= 4) cam.tremY += Math.sin(q.tempo * 47) * 0.0016 * limitar(q.eu.v / 40, 0, 1);
    this.novo = false;
  }

  chuvaEm(s: number): number {
    const z = this.pista!.zonas.find((k) => k.tipo === "chuva");
    if (!z) return 0;
    return suave(z.s0, z.s0 + 260, s) * (1 - suave(z.s1 - 300, z.s1, s)) * (1 - this.rel.valor(this.rel.tunel, s));
  }
  private forcaSombra(): number {
    return limitar(this.pal.solCor[0]! * 0.62 * (1 - this.pal.noite * 0.85), 0, 0.85);
  }
  private sombraVetor(dir: number): void {
    const l = this.luz.sol;
    const h = Math.hypot(l[0]!, l[2]!) || 1;
    const k = Math.min(2.1, h / Math.max(0.05, l[1]!)) / h;
    this.marcas.sx = -l[0]! * k;
    this.marcas.sz = -l[2]! * k * dir;
  }

  private ambiente(m: Mundo, c: CarroVisto, tempo: number, dt: number): void {
    const pal = this.pal, luz = this.luz, cam = this.cam;
    luz.pal = pal;
    luz.rel = this.rel;
    luz.tempo = tempo;
    // o fundo gira com o rumo da estrada
    this.giroCeu = this.rel.rumoEm(cam.s) * cam.dir + (cam.dir < 0 ? 3.14 : 0);
    const az = pal.solLado - Math.sin(this.rel.rumoEm(cam.s) * 0.34) * 0.9;
    const cel = this.tec.de("ceu");
    luz.sol[0] = Math.sin(az) * Math.cos(pal.solAltura);
    luz.sol[1] = Math.sin(pal.solAltura);
    luz.sol[2] = Math.cos(az) * Math.cos(pal.solAltura) * cam.dir;
    void cel;
    // neblina: mais densa dentro da zona
    const visao = m.pista.visaoEm(c.s);
    const exp = pal.nevoa[1]!;
    const zona = Math.pow(2.6, 1 / exp) / (visao * 1.02);
    const f = suave(B.pista.visao, B.obstaculos.neblina.visao, visao);
    luz.dens = mixar(pal.nevoa[0]!, Math.max(pal.nevoa[0]!, zona), f);
    luz.exp = exp;
    luz.fs = c.s + 2;
    luz.fx = c.x;
    luz.fForca = Math.max(pal.farol, this.rel.valor(this.rel.tunel, c.s) * 0.8) * 1.15 * (c.v.tFio > 0 ? 0.25 : 1);
    // relâmpago raro e fraco, só no céu
    this.tRelampago -= dt;
    if (this.tRelampago < 0) {
      this.tRelampago = 9 + acaso() * 14;
      if (this.chuvaEm(c.s) > 0.5 && !this.op.menosMovimento && !this.op.sireneFixa) this.relampago = 1;
    }
    this.relampago = Math.max(0, this.relampago - dt * 2.4);
    this.barroTela = Math.max(0, this.barroTela - dt * (this.chuvaEm(c.s) > 0.3 ? 0.9 : 0.42));
    if (c.v.superficie === 2 && c.v.v > 18) this.barroTela = Math.min(1, this.barroTela + dt * 3.2);
    this.danoTela = seguir(this.danoTela, c.v.inv > 0.75 ? 0.55 : 0, 8, dt);

    const A = this.gAmb.uniforms as Record<string, Float32Array>;
    A["uSolCor"]!.set(pal.solCor); A["uAmb"]!.set(pal.amb); A["uNevoaCor"]!.set(pal.nevoaCor);
    A["uSolDir"]!.set(luz.sol);
    A["uNevoa"]!.set([luz.dens, luz.exp, pal.nevoa[2]!, pal.noite]);
    const t = this.tec;
    A["uTec1"]!.set([t.de("ruido"), t.de("normais"), t.de("rugosidade"), t.de("oclusao")]);
    A["uTec2"]!.set([t.de("ceu"), t.de("sombras"), this.reflexoAtivo ? t.de("reflexo") : 0, t.de("dispersao")]);
  }

  /** Luzes que mexem na cena: sirenes, chama do nitro e helicóptero. */
  private luzes(m: Mundo, est: Estrada, tempo: number, eu: CarroVisto): void {
    const luz = this.luz;
    luz.nPontos = 0;
    const F = this.gEst.uniforms["uFeixe"] as Float32Array;
    F.fill(0);
    let nf = 0;
    for (const x of this.garagem.por.values()) {
      const v = x.v;
      if (!v.ativo || !est.por(x.s, x.x)) continue;
      const X = est.pX, Y = est.pY, z = est.pZ;
      if (z < -14 || z > 150) continue;
      if (!v.fug && v.sirene && v.tDestruido <= 0) {
        piscada(tempo, v.id, this.op.sireneFixa, this.pisca);
        const f = (0.42 + 0.42 * this.pal.noite) * (x === eu ? 0.7 : 1);
        luz.ponto(X - 0.7, Y + 1.9, z, 6.5, 1, 0.07, 0.04, this.pisca.v * f);
        luz.ponto(X + 0.7, Y + 1.9, z, 6.5, 0.06, 0.2, 1, this.pisca.a * f);
      }
      if (x.nitro > 0.1) luz.ponto(X, Y + 0.4, z - 2.6, 3.2, 0.35, 0.6, 1, x.nitro * 0.8);
      if (x !== eu && nf < 4 && this.pal.farol > 0.1) {
        F.set([x.s + 2, x.x, this.pal.farol * (v.holofote ? 1.5 : 0.7), 1], nf * 4);
        nf++;
      }
      if (!v.fug && v.holofote && nf < 4) {
        F.set([x.s + 2, x.x - 0.4, 1.6, 1], nf * 4);
        nf++;
      }
    }
    const lp = this.gEst.uniforms["uLuzPos"] as Float32Array, lc = this.gEst.uniforms["uLuzCor"] as Float32Array;
    lc.fill(0);
    for (let i = 0; i < luz.nPontos; i++) {
      const p = luz.pontos;
      for (let k = 0; k < 4; k++) {
        lp[i * 4 + k] = p[i * 8 + k]!;
        lc[i * 4 + k] = p[i * 8 + 4 + k]!;
      }
    }
    void m;
  }

  /** Folhas e poeira soltas no ar, para dar vida. */
  private soltas(c: CarroVisto, dt: number): void {
    const p = this.pal;
    const ta = this.op.celular ? 5 : 12;
    if (acaso() > dt * ta) return;
    const s = c.s + 18 + acaso() * 50, x = (acaso() - 0.5) * 26;
    if (this.rel.valor(this.rel.tunel, s) > 0) return;
    if (p.a === 0) this.po.nascer(acaso() < 0.4 ? PO.folha : PO.pena, s, x, 0.5 + acaso() * 3, 2, -1.5 + acaso(), 0.4, acaso() < 0.5 ? 0.95 : 0.78, acaso() < 0.5 ? 0.72 : 0.45, 0.2, 1, 1.6);
    else if (p.a < 3) this.po.nascer(PO.folha, s, x, 2 + acaso() * 3, 2, -1 + acaso() * 2, 0, 0.3, 0.42, 0.16, 0.9, 1.6);
  }

  private riscosNoChao(chao: Lote, est: Estrada, dt: number): void {
    const f = this.marcas.fig["pneu"]!, r = this.riscos;
    for (let i = 0; i < 48; i++) {
      const j = i * 5;
      if (r[j + 3]! <= 0) continue;
      r[j + 3]! -= dt;
      const a = limitar(r[j + 3]! / 2.5, 0, 1) * 0.75, s = (r[j]! + r[j + 1]!) / 2, l = r[j + 1]! - r[j]! + 0.15;
      if ((s - this.cam.s) * this.cam.dir < 1 || (s - this.cam.s) * this.cam.dir > 90) continue;
      for (const k of [-0.8, 0.8]) this.marcas.mancha(chao, est, this.luz, f, s, r[j + 2]! + k, 0.26, l, CHAO.comum, rgba(0.6, 0.6, 0.6, a), 0.013);
    }
  }

  /** Luz volumétrica: fachos do farol, do holofote e raios de sol entre as árvores. */
  private volumes(lote: Lote, est: Estrada, eu: CarroVisto, tempo: number): void {
    const t = this.tec.de("volumetrica");
    if (t < 0.02) return;
    const fa = this.figs["facho"]!, ra = this.figs["raio"]!;
    const ar = limitar(this.luz.dens * 60, 0.15, 1.2);
    lote.g = 1;
    lote.corte = -9;
    lote.tinta = 0;
    lote.luz = 0;
    if (this.luz.fForca > 0.2 && this.cam.dir > 0) {
      for (const x of this.garagem.por.values()) {
        const v = x.v;
        if (!v.ativo || (x !== eu && Math.abs(x.s - eu.s) > 60)) continue;
        const forte = !v.fug && v.holofote ? 2.2 : 1;
        const comp = 24 * forte;
        if (!est.por(x.s + 1.7, x.x) || est.pZ < 1.5) continue;
        const X = est.pX, Y = est.pY + 0.62 + x.y, z = est.pZ;
        if (!est.por(x.s + 1.7 + comp, x.x)) continue;
        const X2 = est.pX, Y2 = est.pY + 0.9, z2 = est.pZ;
        lote.mat = rgba(fa.t / 255, TIPO.facho / 255, 0, 1);
        lote.cor = rgba(1, 0.95, 0.82, 0.115 * t * ar * forte);
        for (const l of [-0.62, 0.62]) lote.quatro(z + 0.4, X + l - 0.9, Y - 0.1, z, X + l + 0.9, Y - 0.1, z, X2 + l * 2 + 4.6, Y2 + 0.5, z2, X2 + l * 2 - 4.6, Y2 + 0.5, z2, fa.u0, fa.v1, fa.u1, fa.v1, fa.u1, fa.v0, fa.u0, fa.v0, -99);
      }
    }
    // raios de sol inclinados
    const sol = this.pal.solCor[0]! * (1 - this.pal.noite) * Math.max(0, this.luz.sol[2]!);
    if (sol > 0.3) {
      const base = Math.floor(this.cam.s / 34) * 34;
      const sl = this.luz.sol;
      for (let k = 1; k < 5; k++) {
        const s = base + k * 34;
        const h = Math.sin(s * 12.9898) * 43758.5453, r = h - Math.floor(h);
        const x = (r < 0.5 ? -1 : 1) * (11 + r * 9);
        if (!est.por(s, x) || est.pZ < 7) continue;
        const X = est.pX, Y = est.pY, z = est.pZ;
        const a = 0.10 * t * sol * (0.7 + 0.3 * Math.sin(tempo * 0.6 + s)) * limitar((z - 7) / 12, 0, 1) * (1 - this.luz.nevoa(z)) * limitar((140 - z) / 60, 0, 1);
        if (a < 0.01) continue;
        const inc = sl[0]! * 9 + 2.4;
        lote.mat = rgba(ra.t / 255, TIPO.facho / 255, 0, 1);
        lote.cor = rgba(1, 0.80, 0.48, a);
        lote.quatro(z, X - 3.4, Y, z, X + 1.6, Y, z, X + 1.6 + inc, Y + 12, z, X - 3.4 + inc, Y + 12, z, ra.u0, ra.v1, ra.u1, ra.v1, ra.u1, ra.v0, ra.u0, ra.v0, -99);
      }
    }
  }
  private iscaNaPista(lote: Lote, est: Estrada, cf: CarroVisto, tempo: number): void {
    // para a polícia, a isca aparece como um segundo carro tremido
    if (!est.por(cf.s + 6, -cf.x)) return;
    const f = this.figs["cupe_d0_3"]!;
    this.luz.em(cf.s, cf.x, est.pX, est.pY, est.pZ);
    lote.g = 1; lote.corte = est.pCorte; lote.lado = 0;
    lote.cor = rgba(1, 1, 1, 0.55 + 0.25 * Math.sin(tempo * 31));
    lote.luz = this.luz.cor(1.2);
    const c = this.op.cores[cf.visual.cor % this.op.cores.length]!;
    lote.tinta = rgba(c[0], c[1], c[2], 1);
    lote.mat = rgba(f.t / 255, TIPO.carro / 255, 0, 0);
    lote.figura(f, est.pX, est.pY, est.pZ);
  }

  // ------------------------------------------------------------------ passes de desenho
  private porVista(cam: Camera, reflexo: boolean, folga: number): void {
    const V = this.gVista.uniforms as Record<string, Float32Array>;
    cam.porProj(V["uProj"]!, reflexo);
    cam.porGiro(V["uGiro"]!, folga);
    V["uTremor"]!.set([cam.tremX, cam.tremY]);
  }
  private ceu(cam: Camera, reflexo: boolean, tempo: number, lod: number): void {
    const U = this.gCeu.uniforms as Record<string, Float32Array>;
    const pal = this.pal;
    const prop = (cam.larg / cam.altTela) * (cam.altTela / cam.foco);
    U["uCeu"]!.set([prop, 1 - cam.horizonte + cam.tremY * 0.5, this.giroCeu * 1.0 + (cam === this.camR ? 3.14 : 0), tempo]);
    U["uCeu2"]!.set([pal.mix, reflexo ? 1 : 0, 0, lod]);
    U["uAlto"]!.set(pal.alto); U["uMeio"]!.set(pal.meio); U["uBaixo"]!.set(pal.baixo);
    const sl = this.luz.sol;
    const zs = sl[2]! * (cam === this.camR ? -1 : 1);
    const az = Math.atan2(sl[0]!, zs);
    U["uSolPos"]!.set([Math.abs(az) < 1.3 ? Math.tan(az) : 9 * Math.sign(az), pal.solTela, pal.solTamanho, pal.solHalo]);
    const ch = this.chuvaEm(this.cam.s);
    U["uNuvem"]!.set([pal.nuvem[0]! + ch * 0.08, pal.nuvem[1]!, pal.nuvem[2]! * (1 - ch), this.relampago * this.relampago * 0.5]);
    U["uNuvemCor"]!.set(pal.nuvemCor);
    U["uGiroTela"]!.set([Math.sin(cam.giro), 0]);
    const dens = limitar((this.luz.dens - pal.nevoa[0]!) * 60, 0, 1);
    const passa = (i: number, cam3: string, tinta: string, tam: string) => {
      const f = this.texturas.fundos[FUNDOS[i]!]!;
      f.camadas.forEach((k, j) => {
        (U[cam3]!).set([k.y, k.h, k.passo, k.h], j * 4);
        const t = CAMADAS[i]![j]!;
        (U[tinta]!).set([t[0]!, t[1]!, t[2]!, mixar(t[3]!, 1, dens * [1, 1, 0.92][j]!)], j * 4);
      });
      U[tam]!.set([f.w, f.h]);
    };
    passa(pal.a, "uCamA", "uTintaA", "uTamA");
    passa(pal.b, "uCamB", "uTintaB", "uTamB");
    this.sCeu.resources["uFundoA"] = this.fundos[pal.a];
    this.sCeu.resources["uFundoB"] = this.fundos[pal.b];
    this.tela(this.sCeu, this.eNada);
  }
  private opTela = { geometry: null as unknown as Geometry, shader: null as unknown as Shader, state: null as unknown as State };
  private tela(s: Shader, e: State): void {
    this.opTela.geometry = this.cheia;
    this.opTela.shader = s;
    this.opTela.state = e;
    this.r.encoder.draw(this.opTela as never);
  }
  private ligar(t: Alvo | null, limpa: boolean): void {
    const R = this.r.renderTarget;
    if (t) R.bind({ target: t.rt, clear: limpa, clearColor: [0, 0, 0, 1] } as never);
    else R.bind({ target: (this.r as unknown as { view: { renderTarget: never } }).view.renderTarget, clear: limpa } as never);
  }

  private passes(q: Quadro, c: CarroVisto, chuva: number): void {
    const cam = this.cam, tec = this.tec, pal = this.pal, m = q.mundo;
    const E = this.gEst.uniforms as Record<string, Float32Array>;
    const T2 = this.gTela.uniforms["uTela2"] as Float32Array;
    E["uCarro"]!.set([this.luz.fs, c.x, this.luz.fForca, 46]);
    E["uGramaA"]!.set(pal.gramaA); E["uGramaB"]!.set(pal.gramaB); E["uTerraCor"]!.set(pal.terra); E["uRochaCor"]!.set(pal.rocha);
    E["uCidade"]!.set([pal.noite * 0.62, this.luz.passoPoste, pal.noite, q.guiaX]);
    const st = this.r.state;
    st.resetState();

    // reflexo só quando há água para refletir
    const precisa = tec.de("reflexo") > 0.02 && (m.pista.molhado(cam.s + 120) > 0.02 || this.temPoca(m, cam.s));
    this.reflexoAtivo = precisa;
    if (precisa) {
      this.ligar(this.rReflexo, true);
      T2.set([this.rReflexo.width, this.rReflexo.height, q.tempo, 0]);
      this.ceu(cam, true, q.tempo, 1);
      this.porVista(cam, true, 1);
      (this.gRef.uniforms["uReflexoCfg"] as Float32Array).set([1, 0, 0, 0]);
      this.lote.desenhar(this.r, this.sSprite, this.eReflexo);
      (this.gRef.uniforms["uReflexoCfg"] as Float32Array).set([0, 0, 0, 0]);
    }

    // retrovisor
    const retro = this.mostrarRetro && !q.olharTras;
    if (retro && (!this.op.celular || this.quadros % 2 === 0)) this.retro(q, c);

    // cena
    this.ligar(this.rCena, true);
    T2.set([this.w, this.h, q.tempo, this.op.celular ? 0.6 : 1]);
    this.ceu(cam, false, q.tempo, Math.max(0, Math.log2(1000 / this.h)));
    this.porVista(cam, false, 1);
    this.estrada.desenhar(this.r, this.sEstrada, this.eGrava);
    this.porVista(cam, false, 0.985);
    this.chao.desenhar(this.r, [this.sChao], [this.eChao]);
    this.porVista(cam, false, 0.968);
    this.lote.desenhar(this.r, this.sSprite, this.eTesta);

    // desfoque de movimento: só a paisagem
    const des = tec.de("desfoque") * (this.op.menosMovimento ? 0.25 : 1) * limitar((q.eu.v - 14) / 48, 0, 1.25) * (1 + this.nitro * 0.45);
    let fim = this.rCena;
    this.estrada.por(cam.s + 140 * cam.dir, 0);
    const fugaX = 0.5 + limitar((this.estrada.pX * cam.foco) / Math.max(1, this.estrada.pZ) / cam.larg, -0.3, 0.3);
    if (des > 0.03) {
      this.ligar(this.rBorrado, false);
      (this.gDesf.uniforms["uBorrao"] as Float32Array).set([fugaX, 1 - cam.horizonte, 0.062 * des, this.op.celular ? 6 : 10]);
      this.tela(this.sDesf, this.eNada);
      fim = this.rBorrado;
    }
    // brilho: só o que é claro
    const P = this.gClaros.uniforms["uPasso"] as Float32Array;
    const cor = tec.de("cor");
    if (cor > 0) {
      this.sClaros.resources["uCena"] = fim.source;
      P.set([1 / this.w, 1 / this.h, 0.86, 0]);
      this.ligar(this.rB2, false);
      this.tela(this.sClaros, this.eNada);
      for (let i = 0; i < 2; i++) {
        this.sClaros.resources["uCena"] = this.rB2.source;
        P.set([(1 + i * 1.6) / this.rB2.width, (1 + i * 1.6) / this.rB2.height, 0, 1]);
        this.ligar(this.rB1, false);
        this.tela(this.sClaros, this.eNada);
        this.sClaros.resources["uCena"] = this.rB1.source;
        P[3] = 2;
        this.ligar(this.rB2, false);
        this.tela(this.sClaros, this.eNada);
      }
      this.sFinal.resources["uBrilho"] = this.rB2.source;
    }
    // último passe
    const F = this.gFinal.uniforms as Record<string, Float32Array>;
    const g = pal.grade;
    const claro = 1 - 0.0 * this.relampago;
    F["uGrade"]!.set([g[0]! * claro * (1 + this.rel.valor(this.rel.tunel, c.s) * 0.35), g[1]!, g[2]!, cor > 0 ? cor : 0]);
    F["uEfeito"]!.set([pal.brilho * cor, pal.vinheta * cor, 0.030 * cor, q.tempo]);
    F["uTela3"]!.set([this.barroTela, chuva * (this.op.menosMovimento ? 0.3 : 0.8) * tec.de("particulas"), this.danoTela, cam.larg / cam.altTela]);
    const lr = 0.26, hr = 0.09;
    F["uRetroRet"]!.set(retro ? [0.5 - lr / 2, 1 - this.topoRetro - hr, lr, hr] : [0, 0, 0, 0]);
    F["uPixel"]!.set([1 / this.w, 1 / this.h, this.escala < 0.99 ? 0.45 : 0, 0]);
    F["uSombraCor"]!.set(pal.sombra); F["uLuzCor2"]!.set(pal.luz);
    this.sFinal.resources["uCena"] = fim.source;
    this.ligar(null, true);
    this.tela(this.sFinal, this.eNada);
  }
  /** distância do retrovisor até o topo, em fração da altura */
  topoRetro = 0.018;

  private temPoca(m: Mundo, s: number): boolean {
    let ok = false;
    m.cadaObstaculo(s, s + 130, (o) => {
      if (o.tipo === "poca" || o.tipo === "oleo" || o.tipo === "lama") ok = true;
    });
    return ok;
  }

  /** Retrovisor: a mesma estrada, vista para trás, com as viaturas de frente. */
  private retro(q: Quadro, c: CarroVisto): void {
    const cr = this.camR, m = q.mundo, est = this.estradaR, luz = this.luz;
    cr.larg = this.rRetro.width;
    cr.altTela = this.rRetro.height;
    cr.dir = -1;
    cr.s = c.s - 1.0;
    cr.x = c.x * 0.9;
    cr.alt = m.pista.alturaEm(c.s) + 2.0;
    cr.foco = cr.larg * 0.86;
    cr.horizonte = 0.30;
    cr.giro = 0;
    est.atualizar(cr, this.rel);
    const lp = Float32Array.prototype.slice.call(luz.pontos) as Float32Array, np = luz.nPontos, sol2 = luz.sol[2]!, ff = luz.fForca;
    luz.sol[2] = -sol2 * this.cam.dir;
    luz.fForca = 0;
    const A = this.gAmb.uniforms as Record<string, Float32Array>;
    A["uSolDir"]!.set(luz.sol);
    this.luzes(m, est, q.tempo, c);
    const E = this.gEst.uniforms as Record<string, Float32Array>;
    const farol = E["uCarro"]![2]!;
    E["uCarro"]![2] = 0;
    const lote = this.loteR, chao = this.chaoR;
    lote.limpar();
    chao.limpar();
    this.cen.desenhar(lote, chao, this.marcas, est, luz, cr.s, -1, 130, q.tempo, 0.75, 0, 0);
    for (const t of m.carros) {
      const d = cr.s - t.s;
      if (d > 1 && d < 130) this.carros.transito(lote, chao, est, luz, t, q.alfa, q.tempo, true, 0, 0.8, false);
    }
    for (const x of this.garagem.por.values()) if (x !== c && cr.s - x.s > 1 && cr.s - x.s < 140) this.carros.carro(lote, chao, est, luz, x, q.tempo, false, true, 0, 0.8);
    lote.fechar();
    chao.fechar();
    this.ligar(this.rRetro, true);
    const T2 = this.gTela.uniforms["uTela2"] as Float32Array;
    T2.set([cr.larg, cr.altTela, q.tempo, 0]);
    const tec2 = A["uTec2"]!, r2 = tec2[2]!;
    tec2[2] = 0;
    this.ceu(cr, false, q.tempo, 2.2);
    this.porVista(cr, false, 1);
    est.desenhar(this.r, this.sEstrada, this.eGrava);
    this.porVista(cr, false, 0.985);
    chao.desenhar(this.r, [this.sChao], [this.eChao]);
    this.porVista(cr, false, 0.968);
    lote.desenhar(this.r, this.sSprite, this.eTesta);
    // devolve as luzes da câmera principal
    tec2[2] = r2;
    luz.sol[2] = sol2;
    luz.fForca = ff;
    A["uSolDir"]!.set(luz.sol);
    luz.pontos.set(lp);
    luz.nPontos = np;
    E["uCarro"]![2] = farol;
    this.luzes(m, this.estrada, q.tempo, c);
  }
}
