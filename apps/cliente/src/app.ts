import tamanhos from "virtual:tamanhos";
import { FUNCOES, Mundo, comandoVazio, posicaoBarreiras, posicaoBloqueio, posicaoPregos, type Comando, type Instantaneo, type LadoDesejado, type Modo, type MsgInicio, type MsgResultado, type Nivel, type OpcoesEntrada } from "@fuga/regras";
import { CFG, corHex, coresCarro, lerConfig } from "./config.ts";
import { Entrada } from "./entrada/entrada.ts";
import { menosMovimento, prefs, progresso } from "./guardar.ts";
import { telaAjustes } from "./interface/ajustes.ts";
import { telaEditor } from "./interface/celular/editor.ts";
import { PainelCelular } from "./interface/celular/painel.ts";
import { escalaCelular } from "./interface/celular/botoes.ts";
import { Depurador } from "./interface/depurar.ts";
import { h, ic, botao } from "./interface/dom.ts";
import { telaFuncoes, telaGaragem, telaLado, telaMenu, telaOnline, telaPausa, telaRanking, telaResultado, type AppUI } from "./interface/ecras.ts";
import { telaEspera } from "./interface/espera.ts";
import { Falas } from "./interface/falas.ts";
import type { Painel } from "./interface/painel.ts";
import { PainelPC } from "./interface/pc/painel.ts";
import { Telas } from "./interface/telas.ts";
import { Instrutor } from "./jogo/instrutor.ts";
import type { Partida } from "./jogo/partida.ts";
import { Contador } from "./jogo/progresso.ts";
import { Solo } from "./jogo/solo.ts";
import { Online } from "./rede/online.ts";
import { Sala, servidorVivo, type SituacaoRede } from "./rede/sala.ts";
import { Cena } from "./render/cena.ts";
import { Carregador } from "./render/gl.ts";
import type { Visual } from "./render/carros.ts";
import type { Mira } from "./render/objetos.ts";
import { Qualidade } from "./render/qualidade.ts";
import { Som } from "./som/som.ts";
import { T } from "./textos/texto.ts";

/** Junta tudo: carrega, mostra as telas, roda a corrida e cuida da conexão. */
export class App implements AppUI {
  readonly cena = new Cena();
  readonly entrada = new Entrada();
  readonly telas = new Telas();
  readonly som = new Som();
  readonly qualidade = new Qualidade(this.cena);
  partida: Partida | null = null;
  sala: Sala | null = null;
  temServidor = false;
  celular = false;
  private vitrine: Solo | null = null;
  private painel: Painel | null = null;
  private painelPC: PainelPC | null = null;
  private painelCel: PainelCelular | null = null;
  private falas = new Falas((n) => this.falar(n));
  private instrutor = new Instrutor();
  private contador: Contador | null = null;
  private comando: Comando = comandoVazio();
  depurador: Depurador | null = null;
  private t0 = 0;
  private tempo = 0;
  private miras: Mira[] = [];
  private miraEm = 0;
  private bip = -1;
  private mostrouFim = false;
  private suja = true; // precisa redesenhar mesmo parado
  private sacode = 0;
  private espera: ReturnType<typeof telaEspera> | null = null;
  private camadaRede = h("div", { class: "camada rede-caiu", hidden: true });
  private fps = h("div", { class: "fps", hidden: true });
  private quadros = 0; private tFps = 0;

  constructor(private canvas: HTMLCanvasElement, private raiz: HTMLElement) {
    this.telas.aoTocar = (t) => this.som.clique(t);
    this.entrada.aoTrocar = () => this.escolherLayout();
    raiz.append(this.telas.raiz, this.falas.el, this.instrutor.el, this.camadaRede,
      h("div", { class: "camada girar" }, ic("celular", "grande"), h("h2", {}, T.girar.titulo), h("p", {}, T.girar.texto)), this.fps);
  }

  // ================================================================ abrir
  async abrir(): Promise<void> {
    const inicio = document.getElementById("inicio")!, barra = inicio.querySelector<HTMLElement>(".barra-carga")!, texto = inicio.querySelector<HTMLElement>(".carga-t")!;
    await lerConfig();
    document.title = CFG.nome;
    inicio.querySelector("h1")!.textContent = CFG.nome;
    inicio.querySelector(".sub")!.textContent = CFG.subtitulo;
    inicio.querySelector(".chamada")!.textContent = T.abertura.chamada;
    texto.textContent = T.geral.carregando;
    this.celular = prefs.layout === "celular" || (prefs.layout === "auto" && matchMedia("(pointer: coarse)").matches);
    if (this.celular) this.entrada.aparelho = "toque";
    this.aplicarClasses();
    const car = new Carregador("", tamanhos);
    car.aoAvancar = (p) => {
      barra.style.setProperty("--p", String(p));
      texto.textContent = `${T.geral.carregando} ${Math.round(p * 100)}%`;
    };
    const vivo = servidorVivo();
    await document.fonts.load('700 40px "Barlow Condensed"').catch(() => undefined);
    await this.cena.abrir(this.canvas, this.opCena(), car).catch((e: unknown) => {
      car.aoAvancar = () => undefined; // o aviso de erro não pode ser apagado pela porcentagem
      throw e;
    });
    this.temServidor = await vivo;
    this.canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      // o aparelho tomou a placa de vídeo: recarregar é o caminho seguro
      setTimeout(() => location.reload(), 400);
    });
    addEventListener("resize", () => this.medir());
    screen.orientation?.addEventListener?.("change", () => this.medir());
    document.addEventListener("visibilitychange", () => this.visibilidade());
    matchMedia("(prefers-reduced-motion: reduce)").addEventListener?.("change", () => this.aplicarPrefs());
    this.aplicarPrefs();
    const q = new URLSearchParams(location.search);
    if (q.get("debug") === "1") {
      this.depurador = new Depurador(this);
      this.raiz.append(this.depurador.el);
      (window as unknown as Record<string, unknown>)["fuga"] = this;
    }
    this.criarVitrine();
    this.t0 = performance.now();
    requestAnimationFrame((t) => this.laco(t));

    // voltar para uma corrida que caiu ao recarregar a página
    const antiga = this.temServidor ? await Sala.voltar() : null;
    barra.style.setProperty("--p", "1");
    texto.textContent = this.celular ? T.geral.toque : T.geral.tecla;
    inicio.classList.add("pronto");
    // som e tela cheia só podem começar depois de um toque de verdade
    const primeiroToque = (): void => {
      removeEventListener("keydown", primeiroToque);
      removeEventListener("click", primeiroToque);
      this.som.acordar();
      if (this.celular) this.telaCheia(true);
    };
    addEventListener("keydown", primeiroToque);
    addEventListener("click", primeiroToque);
    const entrar = (e?: Event): void => {
      // sem isto, o mesmo Enter já apertaria o primeiro botão do menu
      e?.preventDefault();
      removeEventListener("keydown", entrar);
      inicio.removeEventListener("click", entrar);
      inicio.remove();
      if (antiga) {
        this.usarSala(antiga);
        return;
      }
      const codigo = (q.get("sala") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
      if (codigo && this.temServidor) this.irOnline(codigo);
      else this.irMenu();
    };
    inicio.addEventListener("click", entrar);
    addEventListener("keydown", entrar);
    if (antiga) entrar();
    // os quadros grandes dos carros chegam depois, sem atrasar o começo
    void this.cena.carregarGrandes(new Carregador("", tamanhos)).catch(() => undefined);
  }
  private opCena() {
    const k = this.celular ? "celular" : "pc", c = CFG.camera, op = c.OPCOES as Record<string, number>;
    return {
      celular: this.celular, distancia: c.CAMERA_DISTANCIA[k], altura: c.CAMERA_ALTURA[k], opcaoCamera: op[prefs.camera] ?? 1, tremor: prefs.tremor, menosMovimento: menosMovimento(), sireneFixa: prefs.sireneFixa,
      cores: coresCarro().map(corHex), resolucao: this.celular ? 1.6 : 2,
    };
  }
  private criarVitrine(): void {
    this.vitrine = new Solo({ modo: "fuga", nivel: "normal", semente: 1000 + Math.floor(Math.random() * 9000), funcoes: [0, 1, 2, 3], visual: progresso.visual, apelido: "", nomeRobo: T.geral.robo, vitrine: true });
    this.cena.recomecar();
    this.porVisuais(this.vitrine);
  }

  // ================================================================ tela
  aplicarPrefs(): void {
    this.escolherLayout();
    this.cena.op = this.opCena();
    this.qualidade.modo = prefs.qualidade;
    this.fps.hidden = !prefs.mostrarFps;
    this.aplicarClasses();
    this.medir();
    this.painel?.arrumar();
    if (prefs.direcao !== "inclinacao") this.entrada.inclinacao.desligar();
  }
  private escolherLayout(): void {
    const novo = prefs.layout === "auto" ? this.entrada.aparelho === "toque" : prefs.layout === "celular";
    if (novo === this.celular) return;
    this.celular = novo;
    this.cena.op = this.opCena();
    this.aplicarClasses();
    this.medir();
    if (this.partida) this.porPainel(this.partida);
    // telas que mudam de conteúdo entre PC e celular
    if (this.telas.atual?.nome === "menu") this.irMenu();
  }
  private aplicarClasses(): void {
    const e = document.documentElement;
    e.classList.toggle("pc", !this.celular);
    e.classList.toggle("celular", this.celular);
    e.classList.toggle("daltonico", prefs.daltonico);
    e.classList.toggle("calmo", menosMovimento());
  }
  medir(): void {
    const l = innerWidth, a = innerHeight;
    const k = this.celular ? Math.max(12, 13.5 * escalaCelular(l, a) / Math.max(1, prefs.escala)) * prefs.escala : Math.max(11, Math.min(32, 18 * Math.min(l / 1600, a / 900))) * prefs.escala;
    document.documentElement.style.fontSize = `${k.toFixed(2)}px`;
    document.documentElement.classList.toggle("justo", !this.celular && l < k * 72);
    const s = getComputedStyle(document.documentElement);
    this.cena.topoRetro = Math.max(0.012, (parseFloat(s.getPropertyValue("--sa-c")) || 0) / a + (this.celular ? 0.012 : 0.015));
    this.cena.medir(l, a);
    this.telas.atual?.arrumar?.();
    this.painel?.arrumar();
    this.suja = true;
    // celular em pé: a corrida solo espera a tela deitar
    if (this.celular && a > l && this.partida && !this.partida.online && !this.telas.atual) this.pausar();
  }
  telaCheia(soLigar = false): void {
    // opcional: no iPhone não existe e tudo segue igual
    try {
      const d = document as Document & { webkitFullscreenElement?: Element };
      if (d.fullscreenElement ?? d.webkitFullscreenElement) {
        if (!soLigar) void document.exitFullscreen?.().catch(() => undefined);
        return;
      }
      const p = document.documentElement.requestFullscreen?.({ navigationUI: "hide" });
      void p?.then(() => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.("landscape")).catch(() => undefined);
    } catch { /* segue sem tela cheia */ }
  }
  private visibilidade(): void {
    const some = document.hidden, p = this.partida;
    if (this.sala) this.sala.enviar("ausente", some);
    if (some) this.entrada.comecar();
    if (p && !p.online && some && !p.fim) this.pausar();
    // sozinho, o som para junto com o jogo
    if (!this.sala) this.som.pausar(some);
    else if (!some) this.som.pausar(false);
    this.t0 = performance.now();
  }

  // ================================================================ navegação
  private porTela(t: Parameters<Telas["abrir"]>[0]): void {
    this.entrada.teclado.ativo = false;
    if (t.nome !== "garagem") this.cena.semCarros = !this.partida || t.nome === "resultado";
    this.telas.abrir(t);
  }
  irMenu(): void {
    this.fecharCorrida();
    this.som.musicaMenu();
    if (!this.vitrine) this.criarVitrine();
    this.porTela(telaMenu(this));
  }
  irLado(): void {
    this.fecharCorrida();
    if (!this.vitrine) this.criarVitrine();
    this.porTela(telaLado(this));
  }
  irGaragem(): void { this.porTela(telaGaragem(this)); }
  irFuncoes(volta: () => void): void { this.porTela(telaFuncoes(this, volta)); }
  irRanking(): void { this.porTela(telaRanking(this)); }
  irOnline(codigo = "", erro = ""): void { this.porTela(telaOnline(this, codigo, erro)); }
  irConfig(volta: () => void): void {
    this.porTela(telaAjustes({ telas: this.telas, entrada: this.entrada, celular: this.celular, volta, aplicar: () => this.aplicarPrefs(), volume: () => this.som.volumes(), editar: () => this.porTela(telaEditor(() => this.irConfig(volta))) }));
  }
  verCarro(sim: boolean): void { this.cena.semCarros = !sim; }
  mostrarVisual(v: Visual): void {
    if (this.vitrine) for (const x of this.vitrine.mundo.veiculos) if (x.fug) this.cena.garagem.visuais.set(x.id, v);
  }

  // ================================================================ corrida
  jogarSolo(modo: "fuga" | "patrulha", nivel: Nivel): void {
    this.comecar(new Solo({ modo, nivel, semente: 1 + Math.floor(Math.random() * 2 ** 31), funcoes: progresso.funcoes, visual: progresso.visual, apelido: prefs.apelido || T.geral.voce, nomeRobo: T.geral.robo }));
  }
  treinar(): void {
    this.comecar(new Solo({ modo: "treino", nivel: "facil", semente: 7, funcoes: progresso.funcoes, visual: progresso.visual, apelido: prefs.apelido || T.geral.voce, nomeRobo: T.geral.robo }));
  }
  private porVisuais(p: Partida): void {
    this.cena.garagem.visuais.clear();
    for (const v of p.mundo.veiculos) {
      const q = p.visualDe(v.id);
      if (q) this.cena.garagem.visuais.set(v.id, q);
    }
  }
  comecar(p: Partida): void {
    this.telas.fechar();
    this.vitrine = null;
    this.partida = p;
    this.mostrouFim = false;
    this.bip = -1;
    this.contador = new Contador();
    this.cena.recomecar();
    this.porVisuais(p);
    this.entrada.comecar();
    this.entrada.teclado.ativo = true;
    this.falas.fechar();
    this.instrutor.comecar(p, () => this.celular);
    this.cena.mostrarRetro = true;
    this.cena.semCarros = false;
    this.porPainel(p);
    this.qualidade.descansar();
    (document.activeElement as HTMLElement | null)?.blur?.();
  }
  private porPainel(p: Partida): void {
    this.painel?.raiz.remove();
    this.painel = this.celular ? (this.painelCel ??= new PainelCelular(this.entrada)) : (this.painelPC ??= new PainelPC());
    this.raiz.prepend(this.painel.raiz);
    this.painel.comecar(p);
  }
  private fecharCorrida(): void {
    this.painel?.raiz.remove();
    this.painel = null;
    this.partida?.sair();
    if (this.partida) this.som.calarCarros();
    this.partida = null;
    this.falas.fechar();
    this.instrutor.fechar();
    this.camadaRede.hidden = true;
    this.entrada.teclado.ativo = false;
    if (this.sala) {
      const s = this.sala;
      this.sala = null;
      s.sair();
    }
    this.espera = null;
  }
  private pausar(): void {
    const p = this.partida;
    if (!p || p.pausada || p.resultado) return;
    if (!p.online) {
      p.pausada = true;
      this.som.calarCarros();
    } else this.sala?.enviar("ausente", true);
    const volta = (): void => {
      if (this.partida !== p) return;
      this.telas.fechar();
      p.pausada = false;
      if (p.online) this.sala?.enviar("ausente", false);
      this.entrada.comecar();
      this.entrada.teclado.ativo = true;
      this.t0 = performance.now();
    };
    const mostrar = (): void => this.porTela(telaPausa({
      online: p.online, continuar: volta, recomecar: p instanceof Solo ? () => this.comecar(new Solo(p.op)) : null, config: () => this.irConfig(mostrar), sair: () => this.irMenu(),
    }));
    mostrar();
  }
  private mostrarResultado(p: Partida, r: MsgResultado): void {
    if (this.mostrouFim) return;
    this.mostrouFim = true;
    this.som.calarCarros();
    const g = this.contador!.fechar(p, r);
    this.falas.fechar();
    this.instrutor.fechar();
    this.painel?.raiz.remove();
    const solo = p instanceof Solo ? p : null;
    this.porTela(telaResultado({
      r, euId: p.eu.id, meuLado: p.eu.lado, minhaSessao: this.sala?.minhaSessao ?? "", fichas: g.fichas, completos: g.completos, recorde: g.recorde, treino: p.treino, online: p.online,
      deNovo: solo ? () => this.comecar(new Solo({ ...solo.op, semente: solo.op.modo === "treino" ? 7 : 1 + Math.floor(Math.random() * 2 ** 31) })) : null,
      trocar: solo ? () => (solo.treino ? this.irLado() : this.jogarSolo(solo.op.modo === "fuga" ? "patrulha" : "fuga", solo.op.nivel)) : null,
      revanche: this.sala && r.ultima ? () => this.sala?.enviar("revanche") : null,
      menu: () => this.irMenu(),
    }));
  }

  // ================================================================ online
  private opEntrada(modo: Modo, lado: LadoDesejado): OpcoesEntrada {
    return { apelido: prefs.apelido, modo, lado, cor: progresso.visual.cor, funcoes: progresso.funcoes, aparelho: this.celular ? "celular" : "pc" };
  }
  async rapida(modo: Modo, lado: LadoDesejado): Promise<void> { this.usarSala(await Sala.rapida(this.opEntrada(modo, lado))); }
  async criarSala(modo: Modo, lado: LadoDesejado): Promise<void> { this.usarSala(await Sala.criar(this.opEntrada(modo, lado))); }
  async entrarSala(codigo: string, lado: LadoDesejado): Promise<void> { this.usarSala(await Sala.entrar(codigo, this.opEntrada("operacao", lado))); }

  private usarSala(s: Sala): void {
    this.sala = s;
    const minha = (): boolean => this.sala === s;
    const mostrarEspera = (): void => {
      this.espera = telaEspera(s, () => this.irMenu(), () => this.irFuncoes(() => {
        s.enviar("escolha", { lado: s.eu?.desejo ?? "tanto", cor: progresso.visual.cor, funcoes: progresso.funcoes });
        if (minha() && !this.partida) mostrarEspera();
      }));
      this.porTela(this.espera);
    };
    s.aoEstado = () => {
      if (!minha()) return;
      this.espera?.mudou();
      // com internet lenta, nomes e cores chegam depois da largada
      const p = this.partida;
      if (p instanceof Online && p.atualizarNomes()) this.porVisuais(p);
    };
    s.aoInicio = (m: MsgInicio) => {
      if (!minha()) return;
      this.espera = null;
      this.comecar(new Online(s, m, progresso.visual));
    };
    s.aoFoto = (f) => {
      const p = this.partida;
      if (!minha() || !(p instanceof Online)) return;
      const antes = p.mundo.veiculos.length;
      p.receber(f as Instantaneo);
      if (p.mundo.veiculos.length !== antes) {
        this.porVisuais(p);
        if (antes === 0) this.painel?.comecar(p);
      }
    };
    s.aoResultado = (r) => { if (minha() && this.partida) this.partida.resultado = r; };
    s.aoFala = (v, n) => {
      const p = this.partida;
      if (!minha() || !p) return;
      this.som.radio();
      this.painel?.avisar(`${p.nomes.get(v) ?? ""}: ${T.corrida.falas[n] ?? ""}`, "info", "mensagem", 3, "fala" + v);
    };
    s.aoMudarRede = (r) => { if (minha()) this.mudouRede(r); };
    mostrarEspera();
  }
  private mudouRede(r: SituacaoRede): void {
    const c = this.camadaRede;
    if (r === "caiu") {
      c.replaceChildren(h("div", { class: "caixa" }, ic("conexao", "grande"), h("h1", {}, T.rede.caiu), h("p", {}, T.rede.voltando), h("div", { class: "relogio-rede" }, h("b"), h("span", {}, T.rede.tempo)), botao(T.pausa.sair, () => this.irMenu(), { icone: "fechar" })));
      c.hidden = false;
      this.som.calarCarros();
    } else if (r === "voltou") {
      c.hidden = true;
      this.painel?.avisar(T.rede.voltou, "bom", "certo", 2.5);
    } else {
      c.hidden = true;
      if (this.partida?.resultado) return;
      this.irMenu();
      this.irOnline("", T.rede.fechou);
    }
  }
  private falar(n: number): void {
    const p = this.partida;
    if (!p || p.eu.fug) return;
    if (this.sala) this.sala.enviar("fala", n);
    else {
      this.som.radio();
      this.painel?.avisar(`${p.nomes.get(p.eu.id) ?? ""}: ${T.corrida.falas[n]}`, "info", "mensagem", 2.5, "fala");
    }
  }

  // ================================================================ laço principal
  private laco(t: number): void {
    requestAnimationFrame((q) => this.laco(q));
    const cru = (t - this.t0) / 1000;
    this.t0 = t;
    if (document.hidden) return;
    const dt = Math.min(0.1, Math.max(0, cru));
    this.entrada.controle.ler();
    if (this.telas.atual) {
      const m = this.entrada.controle.menu();
      if (m) this.telas.controle(m);
    }
    const p = this.partida ?? this.vitrine;
    if (!p) return;
    if (p.pausada && !this.suja) return;
    const jogando = p === this.partida, livre = jogando && !this.telas.atual;
    const c = this.comando;
    let olhar = false;
    if (livre) {
      if (this.falas.aberta) this.falas.teclas(this.entrada.teclado, this.entrada.controle);
      this.entrada.ler(c, dt, p.mundo, p.eu, this.celular);
      if (this.falas.aberta) c.usar = -1;
      olhar = this.entrada.olharTras;
      if (this.entrada.pediuMensagem) this.falas.alternar();
      if (this.entrada.pediuPausa) { if (this.falas.aberta) this.falas.fechar(); else this.pausar(); }
    } else {
      Object.assign(c, comandoVazio());
      this.entrada.teclado.fimDoQuadro();
    }
    p.atualizar(dt, c);
    this.tempo += p.pausada ? 0 : dt * p.ritmo;
    if (jogando) this.contar(p);
    for (const e of p.eventos) {
      this.cena.evento(e, p.eu.id, p.mundo);
      if (!jogando) continue;
      this.som.evento(e, p);
      this.painel?.evento(e, p);
      this.contador?.evento(e, p);
      this.instrutor.evento(e, p);
      this.sentir(e.t, e.v === p.eu.id, e.b);
      if (e.t === "func" && !p.eu.fug && e.v !== p.eu.id && FUNCOES[e.a] !== "turbo" && FUNCOES[e.a] !== "blindagem") this.painel?.avisar(`${p.nomes.get(e.v) ?? ""}: ${T.funcoes.nomes[e.a] ?? ""}`, "info", "mensagem", 1.8, "radio" + e.v);
    }
    if (livre && !p.pausada) this.contador?.passo(p, dt);
    this.mirar(p, livre ? this.entrada.mirando : -1);
    this.cena.mostrarRetro = livre || (jogando && p.pausada);
    this.cena.desenhar({ mundo: p.mundo, eu: p.eu, alfa: p.alfa, dt: p.pausada ? 0 : dt * p.ritmo, tempo: this.tempo, olharTras: olhar, mira: this.miras, desvioS: p.desvioS, desvioX: p.desvioX, guiaX: p.guiaX });
    this.suja = false;
    if (jogando) {
      if (!p.resultado) this.painel?.atualizar(p, dt, this.sala?.ping ?? 0);
      if (livre) this.instrutor.atualizar(p);
      if (!p.pausada && !this.mostrouFim) this.som.quadro(p, dt, c.acel);
      if (p.resultado && !this.mostrouFim) this.mostrarResultado(p, p.resultado);
    }
    if (this.sala?.situacao === "caiu") {
      const b = this.camadaRede.querySelector("b");
      if (b) b.textContent = `${Math.max(0, Math.ceil(20 - (Date.now() - this.sala.caiuEm) / 1000))} s`;
    }
    this.qualidade.quadro(cru, () => this.medir());
    this.quadros++;
    this.tFps += cru;
    if (this.tFps >= 0.5) {
      if (prefs.mostrarFps) this.fps.textContent = `${Math.round(this.quadros / this.tFps)} qps`;
      this.depurador?.numeros(this.quadros / this.tFps);
      this.quadros = this.tFps = 0;
    }
  }
  private contar(p: Partida): void {
    const n = p.contagem > 0 ? Math.ceil(p.contagem - 0.4) : 0;
    if (n !== this.bip) {
      if (n >= 1 && n <= 3) this.som.contagem(n);
      else if (n === 0 && this.bip > 0) this.som.contagem(0);
      this.bip = n;
    }
    if (p.fim && this.bip !== -7 && !this.mostrouFim) {
      this.bip = -7;
      this.som.fim(p.fim.vencedor === p.eu.lado);
    } else if (p.fim) this.bip = -7;
  }
  /** vibração curta nas pancadas */
  private sentir(t: string, meu: boolean, forca: number): void {
    if (!meu) return;
    const f = t === "batida" ? Math.min(1, Math.abs(forca) / 14) : t === "barreira" || t === "bloqueio" || t === "transito" || t === "pedra" || t === "tronco" ? 1 : t === "buraco" || t === "pregos" || t === "pouso" || t === "cavalete" ? 0.5 : t === "raspar" ? 0.2 : t === "nitro" ? 0.3 : 0;
    const agora = performance.now();
    if (f > 0 && agora > this.sacode) {
      this.sacode = agora + (t === "raspar" ? 220 : 90);
      this.entrada.vibrar(f, 30 + f * 90);
    }
  }
  /** Enquanto o botão está segurado, mostra na pista onde a função vai cair. */
  private mirar(p: Partida, i: number): void {
    if (i < 0 || p.eu.fug) {
      if (this.miras.length) this.miras = [];
      return;
    }
    if (this.tempo - this.miraEm < 0.1 && this.miras.length) return;
    this.miraEm = this.tempo;
    const m: Mundo = p.mundo, f = m.fugitivo, l: Mira[] = [];
    if (f) {
      switch (FUNCOES[p.eu.funcoes()[i]!]) {
        case "pregos": { const q = posicaoPregos(m, f); if (q) l.push({ s: q.s, x: q.x, larg: 6.4, comp: 2.4 }); break; }
        case "bloqueio": { const q = posicaoBloqueio(m, f); if (q) for (const x of q.xs) l.push({ s: q.s, x, larg: 4.4, comp: 3 }); break; }
        case "barreiraMovel": for (const q of posicaoBarreiras(m, f)) l.push({ s: q.s, x: q.x, larg: 3, comp: 2 }); break;
        case "pulso": l.push({ s: f.s, x: f.x, larg: 4, comp: 6 }); break;
        default: break;
      }
    }
    this.miras = l;
  }
}
