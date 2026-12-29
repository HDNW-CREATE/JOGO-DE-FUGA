import { B } from "./balance.ts";
import { passoVeiculo } from "./fisica.ts";
import { usarItem } from "./itens.ts";
import { Pista, TAMANHO } from "./pista.ts";
import { passoFuncoes, usarFuncao } from "./policia.ts";
import { Cerebro, pensar } from "./robos.ts";
import { Sorteio, misturar } from "./sorteio.ts";
import { passoTransito, type Carro } from "./transito.ts";
import { DADOS_TRANSITO, ITENS, TRANSITO, comandoVazio, limitar, suave, type Comando, type Evento, type Fim, type Lado, type Modo, type Nivel, type Obstaculo, type TipoEvento, type TipoObst } from "./tipos.ts";
import { Veiculo } from "./veiculo.ts";

export interface Dinamico extends Obstaculo {
  vida: number; // segundos até sumir
  espera: number; // segundos até valer
  dono: number;
}
export interface OpcoesMundo {
  semente: number;
  modo: Modo;
  nivel?: Nivel;
  online?: boolean;
  /** true no cliente online: só prevê o próprio carro */
  previsao?: boolean;
}

/** altura de cada obstáculo: quem passa voando acima disso não bate */
const ALTURA: Partial<Record<TipoObst, number>> = { barreira: 0.8, setaObra: 1.6, cavalete: 0.95, tronco: 0.55, pedra: 1, caixa: 0.8, cone: 0.5, bloqueio: 1.35 };
const AREA: ReadonlySet<TipoObst> = new Set<TipoObst>(["lama", "poca", "oleo", "areia", "galhos"]);

export class Mundo {
  readonly pista: Pista;
  readonly sorte: Sorteio;
  tempo = 0;
  tick = 0;
  veiculos: Veiculo[] = [];
  carros: Carro[] = [];
  dinamicos: Dinamico[] = [];
  removidos = new Set<number>();
  itensPegos = new Set<number>();
  fichasPegas = new Set<number>();
  /** pedras em queda: id do obstáculo -> tempo em que começou a rolar */
  pedras = new Map<number, number>();
  oficinasUsadas = new Set<string>();
  cerco = 0;
  tLento = 0;
  heli = 0;
  heliDono = -1;
  heliEscondido = 0;
  drone = { t: 0, item: -1, dono: -1 };
  corredor = { t: 0, livre: 0 };
  ultimoBloqueio = -9999;
  fim: Fim | null = null;
  eventos: Evento[] = [];
  /** desligado durante o replay da previsão */
  gravaEventos = true;
  cerebros = new Map<number, Cerebro>();
  funcoesQueAcertaram = new Map<string, number>();
  proxId = 1;
  proxDin = 100000;
  proxTransito = 0;
  proxCarro = 50000;
  largou = true;
  /** posição lateral do fugitivo nos últimos instantes, para compensar atraso */
  historicoX = new Float32Array(16);
  /** atraso (s) de cada jogador, medido pelo servidor */
  atraso = new Map<number, number>();
  private nivelFaixa = 0;

  constructor(readonly op: OpcoesMundo) {
    this.pista = new Pista(op.semente, op.modo === "treino");
    this.sorte = new Sorteio(misturar(op.semente, 777));
  }

  // ---------------------------------------------------------------- criação
  criarVeiculo(lado: Lado, robo: boolean, nivel: Nivel = "normal", funcoes: readonly number[] = [1, 3, 4, 8]): Veiculo {
    const v = new Veiculo();
    v.id = this.proxId++;
    v.lado = lado;
    v.robo = robo;
    v.resist = v.dados.resistencia;
    if (lado === "fugitivo") {
      v.nitro = B.nitro.inicial;
      v.s = 90;
      v.x = 1.75;
    } else {
      const k = this.veiculos.filter((o) => !o.fug).length;
      v.s = 32 - k * 9;
      v.x = [1.75, -1.75, 5.25, -5.25][k % 4]!;
      v.energia = B.energia.inicial;
      [v.func0, v.func1, v.func2, v.func3] = [funcoes[0] ?? 0, funcoes[1] ?? 1, funcoes[2] ?? 2, funcoes[3] ?? 3];
      v.sirene = 1;
    }
    v.v = B.carro.velocidadeLargada;
    v.as = v.s;
    v.ax = v.x;
    this.veiculos.push(v);
    if (robo) this.cerebros.set(v.id, new Cerebro(nivel, misturar(this.op.semente, v.id, 9)));
    return v;
  }
  porRobo(id: number, nivel: Nivel): void {
    if (!this.cerebros.has(id)) this.cerebros.set(id, new Cerebro(nivel, misturar(this.op.semente, id, 9)));
  }
  tirarRobo(id: number): void {
    this.cerebros.delete(id);
  }
  veiculo(id: number): Veiculo | undefined {
    for (const v of this.veiculos) if (v.id === id) return v;
    return undefined;
  }
  get fugitivo(): Veiculo | undefined {
    for (const v of this.veiculos) if (v.fug) return v;
    return undefined;
  }
  evento(t: TipoEvento, v: number, a: number, b: number, s: number, x: number): void {
    if (this.gravaEventos) this.eventos.push({ t, v, a, b, s, x });
  }

  // ---------------------------------------------------------------- passo do mundo
  passo(comandos: ReadonlyMap<number, Comando>, dt = B.simulacao.dt): void {
    if (this.fim) return;
    this.tempo += dt;
    this.tick++;
    const fug = this.fugitivo;
    if (fug) this.historicoX[this.tick & 15] = fug.x;
    for (const v of this.veiculos) {
      if (!v.ativo) continue;
      const cer = this.cerebros.get(v.id);
      const c = cer ? pensar(this, v, cer, dt) : comandos.get(v.id) ?? comandoVazio();
      this.usar(v, c);
      passoVeiculo(this, v, c, dt);
    }
    passoTransito(this, dt);
    this.passoDinamicos(dt);
    for (const v of this.veiculos) {
      if (!v.vivo) continue;
      this.colisoesPista(v, dt);
      this.colisoesTransito(v);
    }
    this.colisoesVeiculos();
    if (fug?.vivo) {
      this.coletar(fug, dt);
      this.arriscada(fug, dt);
    }
    passoFuncoes(this, dt);
    this.passoViaturas(dt);
    this.passoCerco(dt);
    this.pontuar(dt);
  }

  /** Só o próprio carro: usado pela previsão do cliente online. */
  passoPrevisto(v: Veiculo, c: Comando, dt = B.simulacao.dt): void {
    passoVeiculo(this, v, c, dt);
    if (!v.vivo) return;
    this.colisoesPista(v, dt);
    this.colisoesTransito(v);
  }

  /** Botão de item ou função: vale só no instante em que aperta. */
  usar(v: Veiculo, c: Comando): void {
    if (!v.fug) {
      v.sirene = c.sirene ? 1 : 0;
      v.holofote = c.holofote ? 1 : 0;
    }
    const u = c.usar | 0;
    if (u === v.usouBotao) return;
    v.usouBotao = u;
    if (u < 0 || u > 3 || !v.vivo || this.op.previsao) return;
    if (v.fug) usarItem(this, v, u);
    else usarFuncao(this, v, u);
  }

  // ---------------------------------------------------------------- consultas
  /** índice do primeiro obstáculo com s >= alvo */
  private indice(s: number): number {
    const o = this.pista.obstaculos;
    let a = 0, b = o.length;
    while (a < b) {
      const m = (a + b) >> 1;
      if (o[m]!.s < s) a = m + 1;
      else b = m;
    }
    return a;
  }
  /** Chama `f` para cada obstáculo ativo entre s0 e s1. */
  cadaObstaculo(s0: number, s1: number, f: (o: Obstaculo) => void): void {
    const o = this.pista.obstaculos;
    for (let i = this.indice(s0); i < o.length && o[i]!.s <= s1; i++) if (!this.removidos.has(o[i]!.id)) f(o[i]!);
    for (const d of this.dinamicos) if (d.s >= s0 && d.s <= s1) f(d);
  }
  private toca(v: Veiculo, o: Obstaculo): boolean {
    const D = v.dados;
    const solo = AREA.has(o.tipo) || o.tipo === "fio" || o.tipo === "buraco";
    const l = solo ? D.largura * 0.36 : D.largura * 0.46;
    const c = solo ? D.comprimento * 0.36 : D.comprimento * 0.47;
    return Math.abs(o.s - v.s) < o.comp / 2 + c && Math.abs(o.x - v.x) < o.larg / 2 + l;
  }
  superficieEm(v: Veiculo): TipoObst | null {
    let r: TipoObst | null = null;
    const o = this.pista.obstaculos;
    for (let i = this.indice(v.s - 11); i < o.length && o[i]!.s <= v.s + 11; i++) if (AREA.has(o[i]!.tipo) && !this.removidos.has(o[i]!.id) && this.toca(v, o[i]!)) r = o[i]!.tipo;
    for (const d of this.dinamicos) if (d.tipo === "oleo" && d.espera <= 0 && this.toca(v, d)) r = "oleo";
    return r;
  }
  naFumaca(v: Veiculo): boolean {
    const f = this.fugitivo;
    return !!f && !v.fug && f.tFumaca > 0 && f.s - v.s > 0 && f.s - v.s < 55 && Math.abs(f.x - v.x) < 5.5;
  }
  /** Fugitivo marcado por helicóptero ou holofote. */
  marcado(): boolean {
    const f = this.fugitivo;
    if (!f || f.tBloqueador > 0) return false;
    if (this.heli > 0 && !this.heliEscondido) return true;
    for (const v of this.veiculos) if (!v.fug && v.vivo && v.holofote && f.s - v.s > 0 && f.s - v.s < B.viatura.holofoteAlcance) return true;
    return false;
  }
  ajudaDistancia(v: Veiculo): number {
    const f = this.fugitivo;
    if (!f || v.fug) return 0;
    const d = f.s - v.s;
    return d <= B.viatura.longe ? 0 : B.viatura.ajudaLonge * limitar((d - B.viatura.longe) / 200, 0.35, 1);
  }
  puxaoGancho(v: Veiculo): number {
    if (!v.fug) return 0;
    for (const p of this.veiculos) if (!p.fug && p.tGancho > 0 && p.vivo) return B.funcoes.gancho.puxao;
    return 0;
  }
  /** Lateral do fugitivo como o policial `id` via na tela dele (até 150 ms atrás). */
  xVisto(id: number): number {
    const f = this.fugitivo!;
    const at = Math.min(this.atraso.get(id) ?? 0, B.rede.atrasoMaximo);
    const passos = Math.min(15, Math.round(at / B.simulacao.dt));
    return passos ? this.historicoX[(this.tick - passos) & 15]! : f.x;
  }

  // ---------------------------------------------------------------- dano e controle
  podePerderControle(v: Veiculo): boolean {
    return v.tProtecao <= 0 && v.tRodopio <= 0 && v.tOleo <= 0;
  }
  /** Tira resistência. Devolve o dano que entrou de verdade. */
  danificar(v: Veiculo, qtd: number, autor = -1, leve = false): number {
    if (v.inv > 0 || !v.vivo) return 0;
    // corrida sozinho: quem está aprendendo sofre menos dano, e o começo é mais leve ainda
    if (v.fug && !v.robo && this.op.modo === "fuga") {
      const A = B.aprendizado[this.op.nivel ?? "normal"];
      qtd *= A.comeco + (A.dano - A.comeco) * suave(20, 70, this.tempo);
    }
    if (v.tBlind > 0 && qtd >= 5) {
      v.tBlind = 0;
      v.inv = 0.5;
      this.evento("escudo", v.id, qtd, 0, v.s, v.x);
      return 0;
    }
    v.resist = Math.max(0, v.resist - qtd);
    if (!leve) v.inv = B.carro.invulneravel;
    const a = autor >= 0 ? this.veiculo(autor) : undefined;
    if (a) {
      a.danoCausado += qtd;
      a.pontos += qtd * B.pontos.dano;
    }
    if (v.resist <= 0 && !this.op.previsao) {
      if (v.fug) this.terminar("policia", "destruido");
      else {
        v.tDestruido = B.viatura.voltaEm;
        this.evento("destruido", v.id, autor, 0, v.s, v.x);
      }
    }
    return qtd;
  }
  rodopiar(v: Veiculo, tempo: number, dir: number): boolean {
    if (!this.podePerderControle(v)) return false;
    v.tRodopio = tempo;
    v.tProtecao = tempo + B.carro.protecaoControle;
    v.vx = dir * 3.4;
    this.evento("rodopio", v.id, dir, 0, v.s, v.x);
    return true;
  }
  terminar(vencedor: Lado, motivo: Fim["motivo"]): void {
    if (this.fim || this.op.previsao) return;
    this.fim = { vencedor, motivo, tempo: this.tempo };
    const f = this.fugitivo;
    for (const v of this.veiculos) {
      if (v.lado === vencedor && !v.reforco) v.pontos += B.pontos.vitoria;
      if (v.fug && vencedor === "fugitivo") v.pontos += Math.max(0, B.pontos.tempoReferencia - this.tempo) * B.pontos.tempoBonus;
      if (!v.fug && vencedor === "policia") v.pontos += Math.max(0, 1 - (f?.s ?? 0) / this.pista.comprimento) * 2500;
    }
    if (vencedor === "policia" && this.funcoesQueAcertaram.size >= 2 && new Set(this.funcoesQueAcertaram.values()).size >= 2)
      for (const v of this.veiculos) if (!v.fug && !v.reforco) v.pontos += B.pontos.equipe;
    this.evento("fim", -1, vencedor === "fugitivo" ? 1 : 0, 0, f?.s ?? 0, 0);
  }

  // ---------------------------------------------------------------- obstáculos
  colisoesPista(v: Veiculo, dt: number): void {
    const O = B.obstaculos;
    const lista = this.pista.obstaculos;
    // pedras rolam quando alguém chega perto
    if (!this.op.previsao)
      for (let i = this.indice(v.s + 40); i < lista.length && lista[i]!.s <= v.s + Math.max(170, v.v * (O.pedra.tempo + 0.9)); i++) {
        const o = lista[i]!;
        if (o.tipo === "pedra" && o.dado !== 0 && !this.pedras.has(o.id)) {
          this.pedras.set(o.id, this.tempo);
          this.evento("pedraCaindo", -1, o.id, 0, o.s, o.x);
        }
      }
    for (let i = this.indice(v.s - 11); i < lista.length && lista[i]!.s <= v.s + 11; i++) {
      const o = lista[i]!;
      if (this.removidos.has(o.id) || !this.toca(v, o)) continue;
      if (o.tipo === "pedra" && o.dado !== 0) {
        const t0 = this.pedras.get(o.id);
        if (t0 === undefined || this.tempo - t0 < O.pedra.tempo) continue;
      }
      this.aplicar(v, o, dt);
    }
    for (let i = this.dinamicos.length - 1; i >= 0; i--) {
      const d = this.dinamicos[i]!;
      if (d.espera <= 0 && Math.abs(d.s - v.s) < 12 && this.toca(v, d)) this.aplicar(v, d, dt);
    }
  }

  private aplicar(v: Veiculo, o: Obstaculo, dt: number): void {
    const O = B.obstaculos;
    const alt = ALTURA[o.tipo];
    if (v.y > (alt ?? 0.05)) return;
    const tt = v.tTodoTerreno > 0;
    const bater = (dano: number, vel: number, some: boolean, ev: TipoEvento) => {
      if (v.inv > 0) return;
      const blindado = v.tBlind > 0;
      this.evento(ev, v.id, dano, v.v, o.s, o.x);
      this.danificar(v, dano);
      v.v *= blindado ? 0.94 : vel;
      if (some) this.remover(o);
    };
    switch (o.tipo) {
      case "lama":
        v.sujeira = Math.min(1, v.sujeira + dt * 2.2);
        if (tt || v.nitroLigado) return;
        v.tLama = O.lama.tempo;
        if (v.v > v.dados.vMax * O.lama.velocidade) v.v -= 46 * dt;
        return;
      case "poca":
        if (tt || v.tBlindTat > 0) return;
        if (v.v > O.poca.acimaDe) v.tAqua = O.poca.tempo;
        else v.v -= 4 * dt;
        return;
      case "oleo":
        if (v.tBlindTat > 0 || Math.abs(v.volante) < 0.15 || !this.podePerderControle(v)) return;
        v.tOleo = O.oleo.tempo;
        v.dirOleo = v.volante > 0 ? 1 : -1;
        v.tProtecao = O.oleo.tempo + B.carro.protecaoControle;
        this.evento("oleo", v.id, v.dirOleo, 0, v.s, v.x);
        if (!v.fug && (o as Dinamico).dono > 0) this.evento("acertou", (o as Dinamico).dono, 5, v.id, v.s, v.x);
        return;
      case "buraco":
        if (v.tBuraco > 0) return;
        v.tBuraco = O.buraco.espera;
        v.v *= O.buraco.velocidade;
        v.vy = 1.6;
        this.evento("buraco", v.id, 0, v.v, o.s, o.x);
        this.danificar(v, O.buraco.dano);
        return;
      case "cone":
        this.evento("cone", v.id, Math.sign(o.x - v.x) || 1, v.v, o.s, o.x);
        this.danificar(v, O.cone.dano, -1, true);
        v.v *= O.cone.velocidade;
        this.remover(o);
        return;
      case "barreira":
      case "setaObra":
        return bater(O.barreira.dano, O.barreira.velocidade, false, "barreira");
      case "bloqueio":
        if (!v.fug) return;
        this.creditar(o as Dinamico, v, 3);
        return bater(B.funcoes.bloqueio.dano, 0.15, false, "bloqueio");
      case "cavalete":
        this.creditar(o as Dinamico, v, 9);
        return bater(O.cavalete.dano, O.cavalete.velocidade, true, "cavalete");
      case "tronco":
        return bater(O.tronco.dano, O.tronco.velocidade, false, "tronco");
      case "pedra":
        return bater(O.pedra.dano, O.pedra.velocidade, false, "pedra");
      case "caixa":
        return bater(O.caixa.dano, O.caixa.velocidade, true, "caixa");
      case "quebraMolas":
        if (v.tBuraco > 0 || v.v < O.quebraMolas.acimaDe) return;
        v.tBuraco = 0.7;
        v.vy = O.quebraMolas.salto + (v.v - O.quebraMolas.acimaDe) * O.quebraMolas.ganho;
        this.evento("salto", v.id, 0, v.v, v.s, v.x);
        return;
      case "rampa":
        if (v.v < 14 || Math.abs(o.x - v.x) > 1.9) return;
        v.vy = O.rampa.subida * limitar(v.v / 50, 0.4, 1);
        v.y = 0.06;
        this.evento("salto", v.id, 1, v.v, v.s, v.x);
        return;
      case "fio":
        if (v.tFio <= 0) this.evento("fio", v.id, 0, 0, o.s, o.x);
        v.tFio = O.fio.tempo;
        return;
      case "pregos": {
        if (!v.fug || v.tPregos > 0.2) return;
        const d = o as Dinamico;
        if (v.reforcado) {
          v.reforcado = 0;
          this.evento("escapou", v.id, 2, d.dono, v.s, v.x);
        } else {
          v.tPregos = B.funcoes.pregos.tempo;
          this.evento("pregos", v.id, d.dono, 0, v.s, v.x);
          this.acerto(d.dono, 2);
        }
        d.vida = Math.min(d.vida, 0.05);
        d.espera = 9;
        return;
      }
    }
  }
  private creditar(d: Dinamico, v: Veiculo, funcao: number): void {
    if (d.dono > 0 && v.fug && v.inv <= 0) this.acerto(d.dono, funcao);
  }
  remover(o: Obstaculo): void {
    const i = this.dinamicos.indexOf(o as Dinamico);
    if (i >= 0) this.dinamicos.splice(i, 1);
    else this.removidos.add(o.id);
  }
  /** Policial acertou uma função: ganha energia e pontos. */
  acerto(id: number, funcao: number): void {
    const p = this.veiculo(id);
    if (!p || p.fug || this.op.previsao) return;
    p.energia = Math.min(B.energia.maximo, p.energia + B.energia.porAcerto);
    p.pontos += B.pontos.acerto;
    this.funcoesQueAcertaram.set(String(funcao), id);
    this.evento("acertou", id, funcao, 0, p.s, p.x);
  }
  criarDinamico(tipo: TipoObst, s: number, x: number, vida: number, espera: number, dono: number, dado = 0): Dinamico {
    const [larg, comp] = TAMANHO[tipo];
    const d: Dinamico = { id: this.proxDin++, tipo, s, x, larg, comp, dado, vida, espera, dono };
    this.dinamicos.push(d);
    return d;
  }
  passoDinamicos(dt: number): void {
    for (let i = this.dinamicos.length - 1; i >= 0; i--) {
      const d = this.dinamicos[i]!;
      if (d.espera > 0 && d.espera < 8) d.espera = Math.max(0, d.espera - dt);
      d.vida -= dt;
      if (d.vida <= 0) this.dinamicos.splice(i, 1);
    }
  }

  // ---------------------------------------------------------------- trânsito
  colisoesTransito(v: Veiculo): void {
    if (v.y > 1.1) return;
    const D = v.dados;
    for (const t of this.carros) {
      if (t.batido > 0) continue;
      const ds = t.s - v.s;
      if (ds > 12 || ds < -12) continue;
      const T = DADOS_TRANSITO[TRANSITO[t.tipo]!];
      const oy = (T.c + D.comprimento) / 2 - Math.abs(ds);
      const ox = (T.l + D.largura) / 2 - Math.abs(t.x - v.x) - 0.06;
      if (oy <= 0 || ox <= 0) continue;
      const dano = B.batida.transito[T.classe];
      const lado = Math.sign(v.x - t.x) || 1;
      const deTraz = ox > 0.55 || oy < ox * 2;
      if (deTraz && ds > 0) {
        const rel = v.v - t.v;
        if (v.inv <= 0) {
          this.evento("transito", v.id, t.id, rel, t.s, t.x);
          this.danificar(v, dano * limitar(rel / 30, 0.35, 1));
          v.v = Math.max(t.v * 0.9, v.v * B.batida.transitoVelocidade);
          v.vx += lado * 2.5;
        }
        t.batido = 6;
        t.v = Math.min(v.v + 6, t.v + 10);
        t.giro = -lado * (T.grande ? 0.5 : 2.6);
      } else {
        if (v.inv <= 0 && Math.abs(v.vx) > 2.5) {
          this.evento("transito", v.id, t.id, Math.abs(v.vx), v.s, v.x);
          this.danificar(v, dano * 0.45);
          v.v *= 0.93;
        }
        v.x += lado * ox;
        v.vx = lado * Math.max(1.6, Math.abs(v.vx) * 0.45);
        if (!T.grande) {
          t.batido = 5;
          t.giro = -lado * 1.4;
        }
      }
    }
  }

  // ---------------------------------------------------------------- batidas entre jogadores
  colisoesVeiculos(): void {
    const L = this.veiculos;
    for (let i = 0; i < L.length; i++)
      for (let j = i + 1; j < L.length; j++) {
        const a = L[i]!, b = L[j]!;
        if (!a.vivo || !b.vivo || Math.abs(a.y - b.y) > 1.2) continue;
        const ds = b.s - a.s;
        const cs = (a.dados.comprimento + b.dados.comprimento) / 2;
        const os = cs - Math.abs(ds);
        if (os <= 0) continue;
        // para policiais humanos vale a lateral que eles viam na tela
        const pol = a.fug ? b : a;
        const f = a.fug ? a : b.fug ? b : null;
        const dx = b.x - a.x;
        const cl = (a.dados.largura + b.dados.largura) / 2;
        let ox = cl - Math.abs(dx);
        if (f && ox <= 0 && ox > -0.5 && this.atraso.has(pol.id)) {
          const visto = cl - Math.abs(this.xVisto(pol.id) - pol.x);
          if (visto > 0) ox = 0.02;
        }
        if (ox <= 0) continue;
        const antes = Math.abs(b.as - a.as);
        if (f) for (const p of [a, b]) if (p.tGancho > 0) this.soltarGancho(p, 1);
        if (antes >= cs - 0.35 && ox > 0.12) this.batidaTraseira(ds > 0 ? a : b, ds > 0 ? b : a, os);
        else this.batidaLateral(a, b, Math.sign(dx) || 1, ox);
      }
  }
  private batidaTraseira(tras: Veiculo, frente: Veiculo, os: number): void {
    const dv = tras.v - frente.v;
    tras.s -= os * 0.6;
    frente.s += os * 0.4;
    if (dv <= 0) return;
    tras.v = frente.v + dv * 0.12;
    frente.v += dv * 0.5;
    if (tras.fug === frente.fug) return;
    this.evento("batida", tras.id, frente.id, dv, frente.s - 2, (tras.x + frente.x) / 2);
    if (dv < B.batida.diferencaMinima) return;
    const base = Math.min(B.batida.danoMaximo, dv * B.batida.danoPorMs);
    if (!tras.fug) {
      const d = this.danificar(frente, base * B.viatura.quebraMatoDano, tras.id);
      this.danificar(tras, base * B.viatura.quebraMatoDefesa, frente.id);
      if (d > 4) tras.energia = Math.min(B.energia.maximo, tras.energia + B.energia.porAcerto);
    } else {
      this.danificar(frente, base, tras.id);
      this.danificar(tras, base * 0.8, frente.id);
    }
  }
  private batidaLateral(a: Veiculo, b: Veiculo, dir: number, ox: number): void {
    a.x -= dir * ox * 0.5;
    b.x += dir * ox * 0.5;
    const rel = (a.vx - b.vx) * dir; // positivo = se aproximando
    if (rel <= 0) return;
    const m = (a.vx + b.vx) / 2;
    const e = Math.min(B.batida.empurraoLateral, rel * 0.6);
    a.vx = m - dir * e * 0.6;
    b.vx = m + dir * e * 0.6;
    if (a.fug === b.fug) return;
    this.evento("batida", a.id, b.id, -rel, (a.s + b.s) / 2, (a.x + b.x) / 2);
    if (rel < B.batida.diferencaMinima) return;
    const base = Math.min(B.batida.danoMaximo * 0.7, rel * B.batida.danoLateralPorMs);
    // quem empurra sofre menos
    const empA = Math.abs(a.vx) > Math.abs(b.vx) ? 0.6 : 1;
    this.danificar(a, base * empA, b.id);
    this.danificar(b, base * (1.6 - empA), a.id);
  }
  soltarGancho(p: Veiculo, motivo: number): void {
    p.tGancho = 0;
    p.tGanchoAviso = 0;
    this.evento("escapou", p.id, 7, motivo, p.s, p.x);
  }

  // ---------------------------------------------------------------- itens, fichas, risco
  private coletar(v: Veiculo, dt: number): void {
    const ima = v.tIma > 0;
    const raioS = ima ? B.itens.imaAlcance * 0.4 : 3.2;
    const raioX = ima ? 9 : 1.9;
    const dentro = (o: { s: number; x: number }) => Math.abs(o.s - v.s) < raioS && Math.abs(o.x - v.x) < raioX && v.y < 2.2;
    for (const i of this.pista.itens) {
      if (i.s < v.s - 12) continue;
      if (i.s > v.s + 12) break;
      if (this.itensPegos.has(i.id) || !dentro(i)) continue;
      if (this.darItem(v, i.tipo)) {
        this.itensPegos.add(i.id);
        this.evento("item", v.id, i.tipo, i.id, i.s, i.x);
      }
    }
    for (const f of this.pista.fichas) {
      if (f.s < v.s - 12) continue;
      if (f.s > v.s + 12) break;
      if (this.fichasPegas.has(f.id) || !dentro(f)) continue;
      this.fichasPegas.add(f.id);
      v.fichas++;
      v.pontos += B.pontos.ficha;
      this.evento("ficha", v.id, f.id, 0, f.s, f.x);
    }
    // oficina relâmpago
    const z = this.pista.zonaEm(v.s, "oficina");
    if (z && v.x * z.dado > 7.3 && v.v <= B.itens.oficinaVMax) {
      v.tNaOficina += dt;
      const chave = `${z.s0}`;
      if (v.tNaOficina > 0.35 && !this.oficinasUsadas.has(chave)) {
        this.oficinasUsadas.add(chave);
        v.resist = Math.min(v.dados.resistencia, v.resist + B.itens.oficinaReparo);
        v.sujeira = 0;
        this.evento("oficina", v.id, B.itens.oficinaReparo, 0, v.s, v.x);
      }
    } else v.tNaOficina = 0;
  }
  /** Coloca o item na mochila. Nitro vai direto para a barra. */
  darItem(v: Veiculo, tipo: number): boolean {
    if (ITENS[tipo] === "nitro") {
      v.nitro = Math.min(B.nitro.maximo, v.nitro + B.nitro.item);
      return true;
    }
    for (let i = 0; i < B.itens.espacos; i++)
      if (v.itens()[i] === 0) {
        v.porItem(i, tipo);
        return true;
      }
    return false;
  }
  private arriscada(v: Veiculo, dt: number): void {
    let noVacuo = false;
    for (const t of this.carros) {
      if (t.batido > 0) continue;
      const T = DADOS_TRANSITO[TRANSITO[t.tipo]!];
      const d0 = t.as - v.as, d1 = t.s - v.s;
      const folga = Math.abs(t.x - v.x) - (T.l + v.dados.largura) / 2;
      if (d0 > 0 && d1 <= 0 && folga > 0 && folga < B.arriscada.quaseBatidaFolga && v.v - t.v > 8 && v.inv <= 0) {
        v.nitro = Math.min(B.nitro.maximo, v.nitro + B.nitro.quaseBatida);
        v.pontos += B.pontos.quaseBatida;
        this.evento("quase", v.id, Math.sign(t.x - v.x), Math.round(folga * 100), t.s, t.x);
      }
      const tras = d1 - T.c / 2 - v.dados.comprimento / 2;
      if (T.grande && tras > B.arriscada.vacuoMin && tras < B.arriscada.vacuoMax && Math.abs(t.x - v.x) < 1.3) noVacuo = true;
    }
    if (noVacuo) {
      const antes = v.tVacuo;
      v.tVacuo += dt;
      if (v.tVacuo >= B.arriscada.vacuoTempo) {
        if (antes < B.arriscada.vacuoTempo) this.evento("vacuo", v.id, 0, 0, v.s, v.x);
        v.nitro = Math.min(B.nitro.maximo, v.nitro + B.nitro.vacuo * dt);
        v.pontos += B.pontos.vacuo * dt;
      }
    } else v.tVacuo = 0;
  }

  // ---------------------------------------------------------------- viaturas, cerco e fim
  private passoViaturas(dt: number): void {
    const f = this.fugitivo;
    const n = limitar(this.veiculos.filter((v) => !v.fug && v.ativo && !v.reforco).length, 0, 3);
    for (const v of this.veiculos) {
      if (v.fug || !v.ativo) continue;
      if (v.reforco) {
        v.tVida -= dt;
        if (v.tVida <= 0 && (!f || Math.abs(f.s - v.s) > 45 || v.tVida < -4)) v.ativo = false;
      }
      if (v.tDestruido > 0) {
        v.tDestruido -= dt;
        if (v.tDestruido <= 0) {
          if (v.reforco) {
            v.ativo = false;
            continue;
          }
          v.tDestruido = 0;
          v.resist = v.dados.resistencia;
          v.inv = 2;
          v.v = Math.max(30, f?.v ?? 40);
          v.s = Math.max(5, (f?.s ?? v.s) - B.viatura.voltaAtras);
          v.x = [-1.75, 1.75, -5.25, 5.25][v.id % 4]!;
          v.vx = v.y = v.vy = 0;
          v.as = v.s;
          v.ax = v.x;
          this.evento("voltou", v.id, 0, 0, v.s, v.x);
        }
        continue;
      }
      v.energia = Math.min(B.energia.maximo, v.energia + B.energia.porSegundo * B.porQuantidade.energia[n]! * dt);
    }
    for (let i = this.veiculos.length - 1; i >= 0; i--) {
      const v = this.veiculos[i]!;
      if (v.reforco && !v.ativo) {
        this.cerebros.delete(v.id);
        this.veiculos.splice(i, 1);
      }
    }
  }
  private passoCerco(dt: number): void {
    const f = this.fugitivo;
    if (!f) return;
    let perto = 0;
    let menor = 9999;
    for (const v of this.veiculos) {
      if (v.fug || !v.vivo) continue;
      const d = Math.abs(f.s - v.s);
      menor = Math.min(menor, d);
      if (d < B.cerco.distancia && Math.abs(f.x - v.x) < B.cerco.lateral && v.tRodopio <= 0) perto++;
    }
    const antes = this.cerco;
    if (perto > 0) this.cerco = Math.min(100, this.cerco + B.cerco.ganho[Math.min(3, perto)]! * suave(B.cerco.largada[0]!, B.cerco.largada[1]!, this.tempo) * dt);
    else this.cerco = Math.max(0, this.cerco - B.cerco.queda * dt);
    const nf = this.cerco >= B.cerco.alerta2 ? 2 : this.cerco >= B.cerco.alerta1 ? 1 : 0;
    if (nf !== this.nivelFaixa) {
      if (nf > this.nivelFaixa) this.evento("cerco", -1, nf, 0, f.s, f.x);
      this.nivelFaixa = nf;
    }
    if (this.cerco >= 100 && antes < 100) return this.terminar("policia", "cerco");
    if (f.v < B.cerco.lentoVelocidade && menor < B.cerco.lentoDistancia) this.tLento += dt;
    else this.tLento = 0;
    if (this.tLento >= B.cerco.lentoTempo) return this.terminar("policia", "parado");
    if (f.s >= this.pista.comprimento) this.terminar("fugitivo", "divisa");
  }
  private pontuar(dt: number): void {
    const f = this.fugitivo;
    if (!f) return;
    for (const v of this.veiculos) {
      if (v.fug) v.pontos += Math.max(0, v.s - v.as) * B.pontos.metro;
      else if (v.vivo && Math.abs(f.s - v.s) < 40) v.pontos += B.pontos.perseguicao * dt;
    }
  }
}
