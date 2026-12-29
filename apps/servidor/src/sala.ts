import { randomInt } from "node:crypto";
import { Room, matchMaker, type Client } from "@colyseus/core";
import {
  B, CORES, LETRAS_CODIGO, MENSAGENS, Mundo, FUNCOES, desempacotar, fotografar, limparApelido, comandoVazio,
  type Comando, type Evento, type Lado, type LinhaResultado, type Modo, type MsgInicio, type MsgResultado, type OpcoesEntrada,
} from "@fuga/regras";
import type { Banco } from "./banco/banco.ts";
import { EstadoSala, Jogador } from "./estado.ts";

interface Piloto {
  sessao: string;
  veiculo: number;
  fila: Comando[];
  ultimo: Comando;
  ack: number;
  ausente: boolean;
  ping: number;
  aquecido: boolean;
  novos: { rm: number[]; it: number[]; fi: number[] };
}

const PASSOS_POR_BATIDA = 2; // 30 batidas por segundo × 2 passos de 1/60 s
const FILA_MAXIMA = 14;

export class SalaCorrida extends Room<{ state: EstadoSala }> {
  static banco: Banco | null = null;
  override maxClients = 4;
  override autoDispose = true;
  override patchRate = 100;
  override maxMessagesPerSecond = 80;
  override state = new EstadoSala();

  private mundo: Mundo | null = null;
  private pilotos = new Map<string, Piloto>();
  private comandos = new Map<number, Comando>();
  private eventos: Evento[] = [];
  private largadaEm = 0;
  private proximaBatida = 0;
  private proximaFoto = 0;
  private fimDaEspera = 0;
  private proximaRodada = 0;
  private ladosAnteriores = new Map<string, Lado>();
  private vistos = { rm: 0, it: 0, fi: 0 };
  private nomesRobos = new Map<number, string>();
  private resultadoGuardado = false;

  override onCreate(op: Partial<OpcoesEntrada> & { privada?: boolean }): void {
    const e = this.state;
    e.fase = "espera";
    e.modo = op.modo === "duelo" ? "duelo" : "operacao";
    e.privada = op.privada === true;
    e.codigo = "";
    e.dono = "";
    e.espera = 0;
    e.rodada = 1;
    e.robos = 0;
    this.maxClients = e.modo === "duelo" ? 2 : 4;
    if (e.privada) {
      let cod = "";
      do cod = Array.from({ length: 5 }, () => LETRAS_CODIGO[randomInt(LETRAS_CODIGO.length)]).join("");
      while (matchMaker.getLocalRoomById(cod));
      this.roomId = cod;
      e.codigo = cod;
      void this.setPrivate(true);
    } else this.fimDaEspera = Date.now() + B.rede.procuraRapida * 1000;

    this.onMessage("c", (cl, m) => this.receberComandos(cl, m));
    this.onMessage("ping", (cl, m) => {
      if (typeof m !== "object" || !m) return;
      const { t, p } = m as { t?: unknown; p?: unknown };
      if (typeof t !== "number") return;
      const ms = typeof p === "number" && p >= 0 && p < 5000 ? Math.round(p) : 0;
      const j = this.state.jogadores.get(cl.sessionId);
      const pi = this.pilotos.get(cl.sessionId);
      if (j) j.ping = ms;
      if (pi) {
        pi.ping = ms;
        this.mundo?.atraso.set(pi.veiculo, ms / 1000);
      }
      cl.send("pong", { t, s: Date.now() });
    });
    this.onMessage("pronto", (cl, m) => {
      const j = this.state.jogadores.get(cl.sessionId);
      if (j && this.state.fase === "espera") j.pronto = m === true;
    });
    this.onMessage("escolha", (cl, m) => this.receberEscolha(cl, m));
    this.onMessage("modo", (cl, m) => {
      if (cl.sessionId !== e.dono || e.fase !== "espera" || !e.privada) return;
      if (m === "duelo" && this.clients.length > 2) return;
      if (m === "duelo" || m === "operacao") {
        e.modo = m;
        this.maxClients = m === "duelo" ? 2 : 4;
      }
    });
    this.onMessage("comecar", (cl) => {
      if (cl.sessionId === e.dono && e.fase === "espera" && e.privada) this.comecar();
    });
    this.onMessage("revanche", (cl) => {
      const j = this.state.jogadores.get(cl.sessionId);
      if (!j || e.fase !== "resultado" || this.proximaRodada) return;
      j.revanche = true;
      if ([...this.state.jogadores.values()].every((o) => o.revanche || !o.conectado)) this.revanche();
    });
    this.onMessage("fala", (cl, m) => {
      const pi = this.pilotos.get(cl.sessionId);
      if (typeof m !== "number" || !Number.isInteger(m) || m < 0 || m >= MENSAGENS || !pi || !this.mundo) return;
      const v = this.mundo.veiculo(pi.veiculo);
      if (!v || v.fug) return;
      for (const c of this.clients) {
        const o = this.pilotos.get(c.sessionId);
        if (o && !this.mundo.veiculo(o.veiculo)?.fug) c.send("fala", { v: pi.veiculo, n: m });
      }
    });
    this.onMessage("ausente", (cl, m) => {
      const pi = this.pilotos.get(cl.sessionId);
      if (!pi) return;
      pi.ausente = m === true;
      this.atualizarRobo(pi);
    });
    this.setSimulationInterval(() => this.bater(), 1000 / 60);
  }

  override onJoin(cl: Client, op: Partial<OpcoesEntrada> = {}): void {
    const j = new Jogador();
    j.sessao = cl.sessionId;
    j.apelido = limparApelido(op.apelido);
    j.desejo = op.lado === "fugitivo" || op.lado === "policia" ? op.lado : "tanto";
    j.lado = "";
    j.cor = inteiro(op.cor, 0, CORES - 1);
    j.pronto = false;
    j.conectado = true;
    j.aparelho = op.aparelho === "celular" ? "celular" : "pc";
    j.veiculo = -1;
    j.total = 0;
    j.ping = 0;
    j.revanche = false;
    [j.f0, j.f1, j.f2, j.f3] = quatroFuncoes(op.funcoes);
    this.state.jogadores.set(cl.sessionId, j);
    if (!this.state.dono) this.state.dono = cl.sessionId;
  }

  override onDrop(cl: Client): void {
    const j = this.state.jogadores.get(cl.sessionId);
    if (j) j.conectado = false;
    const pi = this.pilotos.get(cl.sessionId);
    if (pi) this.atualizarRobo(pi, true);
    if (this.state.fase === "corrida" || this.state.fase === "contagem") this.allowReconnection(cl, B.rede.voltarEm).catch(() => undefined);
  }
  override onReconnect(cl: Client): void {
    const j = this.state.jogadores.get(cl.sessionId);
    if (j) j.conectado = true;
    const pi = this.pilotos.get(cl.sessionId);
    if (pi && this.mundo) {
      pi.fila.length = 0;
      pi.ausente = false;
      pi.aquecido = false;
      this.atualizarRobo(pi);
      cl.send("inicio", this.mensagemInicio(pi, true));
    }
  }
  override onLeave(cl: Client): void {
    const pi = this.pilotos.get(cl.sessionId);
    if (pi && this.mundo && this.state.fase !== "espera") {
      this.mundo.porRobo(pi.veiculo, "normal");
      this.pilotos.delete(cl.sessionId);
    }
    this.state.jogadores.delete(cl.sessionId);
    if (this.state.dono === cl.sessionId) this.state.dono = [...this.state.jogadores.keys()][0] ?? "";
    if (this.state.fase === "resultado" && this.state.jogadores.size && [...this.state.jogadores.values()].every((o) => o.revanche)) this.revanche();
  }

  // ---------------------------------------------------------------- mensagens
  private receberEscolha(cl: Client, m: unknown): void {
    const j = this.state.jogadores.get(cl.sessionId);
    if (!j || (this.state.fase !== "espera" && this.state.fase !== "resultado") || typeof m !== "object" || !m) return;
    const o = m as Record<string, unknown>;
    if (o.lado === "fugitivo" || o.lado === "policia" || o.lado === "tanto") j.desejo = o.lado;
    if (o.cor !== undefined) j.cor = inteiro(o.cor, 0, CORES - 1);
    if (o.funcoes !== undefined) [j.f0, j.f1, j.f2, j.f3] = quatroFuncoes(o.funcoes);
  }
  /** Recebe um pacote de comandos. Só guarda os novos, na ordem, com limite de tamanho. */
  private receberComandos(cl: Client, m: unknown): void {
    const pi = this.pilotos.get(cl.sessionId);
    if (!pi || !Array.isArray(m) || m.length > 8) return;
    let ult = pi.fila.length ? pi.fila[pi.fila.length - 1]!.seq : pi.ack;
    for (const d of m) {
      const c = desempacotar(d);
      if (!c || c.seq <= ult || c.seq > ult + 600) continue;
      pi.fila.push(c);
      ult = c.seq;
    }
    // fila grande demais: descarta os mais antigos (ninguém ganha tempo extra)
    while (pi.fila.length > FILA_MAXIMA) {
      const fora = pi.fila.shift()!;
      if (fora.usar >= 0 && pi.fila[0] && pi.fila[0].usar < 0) pi.fila[0].usar = fora.usar;
      pi.ack = fora.seq;
    }
  }
  private atualizarRobo(pi: Piloto, caiu = false): void {
    if (!this.mundo) return;
    if (caiu || pi.ausente) this.mundo.porRobo(pi.veiculo, "normal");
    else this.mundo.tirarRobo(pi.veiculo);
  }

  // ---------------------------------------------------------------- partida
  private comecar(): void {
    const e = this.state;
    void this.lock();
    e.espera = 0;
    this.sortearLados();
    this.montarRodada();
  }
  private sortearLados(): void {
    const js = [...this.state.jogadores.values()];
    const antes = (j: Jogador) => this.ladosAnteriores.get(j.sessao);
    const foge = js.filter((j) => j.desejo === "fugitivo");
    const tanto = js.filter((j) => j.desejo === "tanto");
    // na revanche, quem fugiu dá a vez para outra pessoa
    const semRepetir = (l: Jogador[]) => (l.some((j) => antes(j) !== "fugitivo") ? l.filter((j) => antes(j) !== "fugitivo") : l);
    let grupo = semRepetir(foge);
    if (!grupo.length) grupo = semRepetir(tanto);
    let escolhido = grupo.length ? grupo[randomInt(grupo.length)] : undefined;
    // dois querendo só polícia no duelo: sorteia
    if (!escolhido && this.state.modo === "duelo" && js.length === 2) {
      const l = semRepetir(js);
      escolhido = l[randomInt(l.length)];
    }
    for (const j of js) j.lado = j === escolhido ? "fugitivo" : "policia";
  }
  private montarRodada(): void {
    const e = this.state;
    const semente = randomInt(1, 2 ** 31 - 1);
    const m = new Mundo({ semente, modo: e.modo as Modo, nivel: "normal", online: true });
    this.mundo = m;
    this.pilotos.clear();
    this.comandos.clear();
    this.eventos = [];
    this.vistos = { rm: 0, it: 0, fi: 0 };
    this.nomesRobos.clear();
    this.resultadoGuardado = false;
    const js = [...e.jogadores.values()];
    const maxPol = e.modo === "duelo" ? 1 : 3;
    const criar = (j: Jogador | null, lado: Lado) => {
      const v = m.criarVeiculo(lado, !j, "normal", j ? [j.f0, j.f1, j.f2, j.f3] : roboFuncoes(m.veiculos.length));
      if (!j) {
        this.nomesRobos.set(v.id, `Robô ${this.nomesRobos.size + 1}`);
        return;
      }
      j.veiculo = v.id;
      j.revanche = false;
      this.pilotos.set(j.sessao, { sessao: j.sessao, veiculo: v.id, fila: [], ultimo: comandoVazio(), ack: 0, ausente: false, ping: j.ping, aquecido: false, novos: { rm: [], it: [], fi: [] } });
      this.ladosAnteriores.set(j.sessao, lado);
      if (!j.conectado) m.porRobo(v.id, "normal");
    };
    criar(js.find((j) => j.lado === "fugitivo") ?? null, "fugitivo");
    const pol = js.filter((j) => j.lado === "policia").slice(0, maxPol);
    for (const j of pol) criar(j, "policia");
    for (let i = pol.length; i < maxPol; i++) criar(null, "policia");
    e.robos = this.nomesRobos.size;
    e.fase = "contagem";
    const agora = Date.now();
    this.largadaEm = agora + B.rede.contagem * 1000;
    this.proximaBatida = this.largadaEm;
    this.proximaFoto = 0;
    for (const c of this.clients) {
      const pi = this.pilotos.get(c.sessionId);
      if (pi) c.send("inicio", this.mensagemInicio(pi, false));
    }
  }
  private mensagemInicio(pi: Piloto, recomeco: boolean): MsgInicio {
    const m = this.mundo!;
    return {
      semente: m.op.semente, modo: m.op.modo, meuVeiculo: pi.veiculo, rodada: this.state.rodada, comecaEm: this.largadaEm, relogio: Date.now(), recomeco,
      removidos: [...m.removidos], itens: [...m.itensPegos], fichas: [...m.fichasPegas],
    };
  }

  /** Relógio da sala: cuida da espera, da contagem e dos passos da corrida. */
  private bater(): void {
    const e = this.state;
    const agora = Date.now();
    if (e.fase === "espera") {
      if (e.privada) {
        const js = [...e.jogadores.values()];
        if (js.length >= 2 && js.every((j) => j.pronto)) this.comecar();
      } else if (e.jogadores.size) {
        e.espera = Math.max(0, Math.ceil((this.fimDaEspera - agora) / 1000));
        if (e.jogadores.size >= this.maxClients || agora >= this.fimDaEspera) this.comecar();
      }
      return;
    }
    if (e.fase === "contagem" && agora >= this.largadaEm) e.fase = "corrida";
    if (e.fase === "contagem" && agora >= this.proximaFoto) {
      this.proximaFoto = agora + 250;
      this.enviarFoto();
    }
    if (e.fase === "resultado" && this.proximaRodada && agora >= this.proximaRodada) {
      this.proximaRodada = 0;
      this.montarRodada();
      return;
    }
    if (e.fase !== "corrida" || !this.mundo) return;
    // se o computador engasgou, recupera no máximo 6 batidas
    if (agora - this.proximaBatida > 200) this.proximaBatida = agora - 200;
    while (agora >= this.proximaBatida && this.state.fase === "corrida") {
      this.proximaBatida += 1000 / 30;
      this.simular();
      if (agora >= this.proximaFoto || this.mundo.fim) {
        this.proximaFoto = Math.max(this.proximaFoto + 50, agora - 20);
        this.enviarFoto();
      }
      if (this.mundo.fim) this.encerrar();
    }
  }
  private simular(): void {
    const m = this.mundo!;
    for (let i = 0; i < PASSOS_POR_BATIDA; i++) {
      for (const pi of this.pilotos.values()) {
        // junta dois comandos antes de começar, para absorver oscilação da rede
        if (!pi.aquecido && pi.fila.length >= 2) pi.aquecido = true;
        const c = pi.aquecido ? pi.fila.shift() : undefined;
        if (c) {
          pi.ultimo = c;
          pi.ack = c.seq;
        } else {
          pi.aquecido = false;
          pi.ultimo = { ...pi.ultimo, usar: pi.ultimo.usar };
        }
        // fila crescendo sem parar: anda um a mais, sem dar passo extra ao carro
        if (pi.fila.length > 8 && m.tick % 10 === 0) {
          const f = pi.fila.shift()!;
          if (f.usar >= 0 && pi.fila[0] && pi.fila[0].usar < 0) pi.fila[0].usar = f.usar;
          pi.ack = f.seq;
        }
        this.comandos.set(pi.veiculo, pi.ultimo);
      }
      m.passo(this.comandos);
      if (m.eventos.length) {
        this.eventos.push(...m.eventos);
        m.eventos.length = 0;
      }
    }
  }
  private enviarFoto(): void {
    const m = this.mundo!;
    const pega = (s: Set<number>, k: "rm" | "it" | "fi") => {
      if (s.size === this.vistos[k]) return [];
      const novos = [...s].slice(this.vistos[k]);
      this.vistos[k] = s.size;
      return novos;
    };
    const novos = { rm: pega(m.removidos, "rm"), it: pega(m.itensPegos, "it"), fi: pega(m.fichasPegas, "fi") };
    const ack: number[] = [];
    for (const pi of this.pilotos.values()) ack.push(pi.veiculo, pi.ack);
    this.broadcast("f", fotografar(m, this.eventos, novos, ack));
    this.eventos = [];
  }
  private encerrar(): void {
    const e = this.state, m = this.mundo!, fim = m.fim!;
    e.fase = "resultado";
    const ultima = !(e.modo === "duelo" && e.rodada === 1);
    const linhas: LinhaResultado[] = [];
    for (const v of m.veiculos) {
      if (v.reforco) continue;
      const pi = [...this.pilotos.values()].find((p) => p.veiculo === v.id);
      const j = pi && e.jogadores.get(pi.sessao);
      const pontos = Math.round(v.pontos);
      if (j) j.total += pontos;
      linhas.push({ veiculo: v.id, apelido: j?.apelido ?? this.nomesRobos.get(v.id) ?? "Robô", lado: v.lado, robo: !j, pontos, total: j?.total ?? pontos, fichas: v.fichas, sessao: j?.sessao ?? "" });
    }
    if (!this.resultadoGuardado) {
      this.resultadoGuardado = true;
      for (const l of linhas)
        if (!l.robo) SalaCorrida.banco?.guardar({ apelido: l.apelido, lado: l.lado, resultado: fim.vencedor === l.lado ? "venceu" : "perdeu", pontos: l.pontos, tempo: fim.tempo, distancia: m.fugitivo?.s ?? 0, modo: e.modo });
    }
    linhas.sort((a, b) => b.total - a.total);
    const r: MsgResultado = { vencedor: fim.vencedor, motivo: fim.motivo, tempo: fim.tempo, distancia: m.fugitivo?.s ?? 0, rodada: e.rodada, ultima, linhas };
    this.broadcast("resultado", r);
    if (!ultima) {
      // duelo: troca os lados e corre de novo
      e.rodada = 2;
      for (const j of e.jogadores.values()) j.lado = j.lado === "fugitivo" ? "policia" : "fugitivo";
      this.proximaRodada = Date.now() + 7000;
    }
  }
  private revanche(): void {
    const e = this.state;
    e.rodada = 1;
    for (const j of e.jogadores.values()) {
      j.total = 0;
      j.revanche = false;
      j.pronto = false;
    }
    this.sortearLados();
    this.montarRodada();
  }
}

function inteiro(v: unknown, a: number, b: number): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(b, Math.max(a, Math.trunc(v))) : a;
}
/** Aceita só 4 funções válidas e diferentes. */
export function quatroFuncoes(v: unknown): [number, number, number, number] {
  const out: number[] = [];
  if (Array.isArray(v)) for (const n of v) if (typeof n === "number" && Number.isInteger(n) && n >= 0 && n < FUNCOES.length && !out.includes(n) && out.length < 4) out.push(n);
  for (const n of [0, 1, 2, 3, 4]) if (out.length < 4 && !out.includes(n)) out.push(n);
  return out as [number, number, number, number];
}
function roboFuncoes(i: number): number[] {
  return [[0, 1, 2, 9], [0, 3, 4, 6], [0, 7, 10, 5]][i % 3]!;
}
