import { ColyseusSDK, type Room } from "@colyseus/sdk";
import type { FaseSala, LadoDesejado, Modo, MsgInicio, MsgResultado, OpcoesEntrada } from "@fuga/regras";
import { sessao } from "../guardar.ts";

export interface JogadorSala {
  sessao: string; apelido: string; desejo: LadoDesejado; lado: string; cor: number; pronto: boolean; conectado: boolean; aparelho: string; veiculo: number; total: number; ping: number; revanche: boolean;
}
export interface EstadoSala {
  fase: FaseSala; modo: Modo; codigo: string; privada: boolean; dono: string; espera: number; rodada: number; robos: number;
  jogadores: Map<string, JogadorSala>;
}

/** Endereço do servidor: o mesmo que entregou a página. */
export function enderecoServidor(): string | null {
  return location.protocol === "http:" || location.protocol === "https:" ? location.origin : null;
}
export async function servidorVivo(): Promise<boolean> {
  const e = enderecoServidor();
  if (!e) return false;
  try {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), 4000);
    const r = await fetch(e + "/api/saude", { signal: c.signal, cache: "no-store" });
    clearTimeout(t);
    return r.ok && (r.headers.get("content-type") ?? "").includes("json");
  } catch {
    return false;
  }
}

export type SituacaoRede = "ligada" | "caiu" | "voltou" | "fechada";

/** Conexão com uma sala. Cuida de entrar, medir o atraso, cair e voltar. */
export class Sala {
  ping = 0;
  /** relógio do servidor menos o relógio daqui, em ms */
  difRelogio = 0;
  situacao: SituacaoRede = "ligada";
  caiuEm = 0;
  private melhor = Infinity;
  private relogio = 0;
  aoEstado: () => void = () => undefined;
  aoInicio: (m: MsgInicio) => void = () => undefined;
  aoFoto: (f: unknown) => void = () => undefined;
  aoResultado: (r: MsgResultado) => void = () => undefined;
  aoFala: (v: number, n: number) => void = () => undefined;
  aoMudarRede: (s: SituacaoRede) => void = () => undefined;

  private constructor(readonly room: Room<unknown, EstadoSala>) {
    room.reconnection.minUptime = 0;
    room.reconnection.maxRetries = 24;
    room.reconnection.minDelay = 400;
    room.reconnection.maxDelay = 1500;
    this.lembrar();
    room.onStateChange(() => this.aoEstado());
    room.onMessage("inicio", (m: MsgInicio) => {
      if (this.melhor === Infinity) this.difRelogio = m.relogio - Date.now();
      this.lembrar();
      this.aoInicio(m);
    });
    room.onMessage("f", (f: unknown) => this.aoFoto(f));
    room.onMessage("resultado", (r: MsgResultado) => this.aoResultado(r));
    room.onMessage("fala", (m: { v: number; n: number }) => this.aoFala(m.v, m.n));
    room.onMessage("pong", (m: { t: number; s: number }) => {
      const agora = performance.now();
      const ida = agora - m.t;
      this.ping = this.ping ? this.ping * 0.7 + ida * 0.3 : ida;
      // a medida com menor atraso é a mais certa
      if (ida <= this.melhor + 4) {
        this.melhor = Math.min(this.melhor, ida);
        this.difRelogio = m.s + ida / 2 - Date.now();
      } else this.melhor += 0.5;
    });
    room.onDrop(() => this.mudar("caiu"));
    room.onReconnect(() => {
      this.lembrar();
      this.mudar("voltou");
    });
    room.onLeave(() => this.mudar("fechada"));
    room.onError(() => undefined);
    this.relogio = window.setInterval(() => this.medir(), 1000);
    this.medir();
  }
  private mudar(s: SituacaoRede): void {
    if (this.situacao === "fechada") return;
    if (s === "caiu" && this.situacao !== "caiu") this.caiuEm = Date.now();
    this.situacao = s === "voltou" ? "ligada" : s;
    if (s === "fechada") {
      clearInterval(this.relogio);
      sessao.por("volta", null);
    }
    this.aoMudarRede(s);
  }
  private lembrar(): void {
    sessao.por("volta", JSON.stringify({ t: this.room.reconnectionToken, em: Date.now() }));
  }
  private medir(): void {
    if (this.situacao !== "ligada") return;
    this.room.send("ping", { t: performance.now(), p: this.ping });
    if (this.estado?.fase === "corrida") this.lembrar();
  }
  get estado(): EstadoSala {
    return this.room.state;
  }
  get minhaSessao(): string {
    return this.room.sessionId;
  }
  get eu(): JogadorSala | undefined {
    return this.estado?.jogadores?.get(this.minhaSessao);
  }
  agoraServidor(): number {
    return Date.now() + this.difRelogio;
  }
  enviar(tipo: string, dado?: unknown): void {
    if (this.situacao === "ligada") this.room.send(tipo, dado as never);
  }
  sair(): void {
    clearInterval(this.relogio);
    sessao.por("volta", null);
    this.situacao = "fechada";
    void this.room.leave().catch(() => undefined);
  }

  // ---------------------------------------------------------------- entrar
  private static cliente(): ColyseusSDK {
    const e = enderecoServidor();
    if (!e) throw new Error("sem servidor");
    return new ColyseusSDK(e);
  }
  static async rapida(op: OpcoesEntrada): Promise<Sala> {
    return new Sala((await Sala.cliente().joinOrCreate<EstadoSala>("corrida", { ...op, privada: false })) as Room<unknown, EstadoSala>);
  }
  static async criar(op: OpcoesEntrada): Promise<Sala> {
    return new Sala((await Sala.cliente().create<EstadoSala>("corrida", { ...op, privada: true })) as Room<unknown, EstadoSala>);
  }
  static async entrar(codigo: string, op: OpcoesEntrada): Promise<Sala> {
    return new Sala((await Sala.cliente().joinById<EstadoSala>(codigo.toUpperCase(), op)) as Room<unknown, EstadoSala>);
  }
  /** Volta para a corrida depois de recarregar a página, se ainda der tempo. */
  static async voltar(): Promise<Sala | null> {
    const t = sessao.ler("volta");
    if (!t) return null;
    sessao.por("volta", null);
    try {
      const { t: token, em } = JSON.parse(t) as { t: string; em: number };
      if (!token || Date.now() - em > 20000) return null;
      return new Sala((await Sala.cliente().reconnect<EstadoSala>(token)) as Room<unknown, EstadoSala>);
    } catch {
      return null;
    }
  }
}
