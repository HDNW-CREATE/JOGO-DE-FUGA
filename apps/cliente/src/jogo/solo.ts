import { B, Mundo, comandoVazio, type Comando, type Evento, type Fim, type Lado, type LinhaResultado, type Modo, type MsgResultado, type Nivel, type Veiculo } from "@fuga/regras";
import type { Visual } from "../render/carros.ts";
import type { Partida } from "./partida.ts";

const DT = B.simulacao.dt;

export interface OpSolo {
  modo: Extract<Modo, "fuga" | "patrulha" | "treino">;
  nivel: Nivel;
  semente: number;
  funcoes: number[];
  visual: Visual;
  apelido: string;
  nomeRobo: string;
  /** cena de fundo do menu: um robô dirige e nada termina */
  vitrine?: boolean;
}

/** Corrida inteira dentro do aparelho, com as mesmas regras do servidor. */
export class Solo implements Partida {
  readonly mundo: Mundo;
  readonly online = false;
  readonly treino: boolean;
  eu: Veiculo;
  alfa = 1;
  contagem = 0;
  ritmo = 1;
  pausada = false;
  guiaX = -99;
  desvioS = 0;
  desvioX = 0;
  private usar = -1;
  nomes = new Map<number, string>();
  readonly eventos: Evento[] = [];
  resultado: MsgResultado | null = null;
  fim: Fim | null = null;
  private acumulado = 0;
  private comandos = new Map<number, Comando>();
  private tFim = 0;

  constructor(readonly op: OpSolo) {
    const m = (this.mundo = new Mundo({ semente: op.semente, modo: op.modo, nivel: op.nivel }));
    this.treino = op.modo === "treino";
    const policia = op.modo === "patrulha";
    const fug = m.criarVeiculo("fugitivo", policia || !!op.vitrine, op.nivel);
    this.nomes.set(fug.id, policia ? op.nomeRobo : op.apelido);
    this.eu = fug;
    const n = this.treino ? 0 : op.vitrine ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const meu = policia && i === 0;
      const v = m.criarVeiculo("policia", !meu, op.nivel, meu ? op.funcoes : [[0, 1, 2, 9], [0, 3, 4, 6], [0, 7, 10, 5]][i % 3]!);
      this.nomes.set(v.id, meu ? op.apelido : `${op.nomeRobo} ${i + (policia ? 0 : 1)}`);
      if (meu) this.eu = v;
    }
    this.contagem = op.vitrine ? 0 : this.treino ? 1.6 : 3.4;
    if (op.vitrine) {
      // começa já rodando, num lugar bonito
      for (const v of m.veiculos) {
        v.s += 700;
        v.as = v.s;
        v.v = 46;
      }
      while (m.proxTransito < m.pista.transito.length && m.pista.transito[m.proxTransito]!.s < 640) m.proxTransito++;
    }
  }
  visualDe(id: number): Visual | null {
    const v = this.mundo.veiculo(id);
    return v?.fug && (id === this.eu.id || this.op.vitrine) ? this.op.visual : null;
  }

  atualizar(dt: number, c: Comando): void {
    this.eventos.length = 0;
    if (c.usar >= 0) this.usar = c.usar;
    if (this.pausada) return;
    if (this.contagem > 0) {
      this.contagem = Math.max(0, this.contagem - dt);
      this.alfa = 1;
      return;
    }
    const m = this.mundo;
    // Reflexo: o jogo desacelera e quem dirige ganha tempo para pensar
    const alvo = this.eu.fug && this.eu.tReflexo > 0 && !this.op.vitrine ? B.itens.reflexoEscala : 1;
    this.ritmo += (alvo - this.ritmo) * Math.min(1, dt * 7);
    this.acumulado = Math.min(this.acumulado + dt * this.ritmo, DT * 6);
    this.comandos.set(this.eu.id, c);
    while (this.acumulado >= DT) {
      this.acumulado -= DT;
      c.usar = this.usar;
      this.usar = -1;
      m.passo(this.comandos);
      if (m.eventos.length) {
        for (const e of m.eventos) this.eventos.push(e);
        m.eventos.length = 0;
      }
    }
    c.usar = -1;
    this.alfa = this.acumulado / DT;
    if (this.op.vitrine) {
      if (m.fugitivo!.resist < 60) m.fugitivo!.resist = 100;
      m.cerco = Math.min(m.cerco, 40);
      return;
    }
    if (m.fim) {
      this.fim = m.fim;
      this.tFim += dt;
      if (this.tFim > 1.7 && !this.resultado) this.resultado = this.montar(m.fim);
    }
  }
  desistir(): void {
    const m = this.mundo;
    if (!m.fim) m.terminar(this.eu.fug ? "policia" : "fugitivo", "desistiu");
    this.fim = m.fim;
    this.resultado = this.montar(m.fim!);
  }
  private montar(f: Fim): MsgResultado {
    const m = this.mundo;
    const linhas: LinhaResultado[] = m.veiculos.filter((v) => !v.reforco).map((v) => ({
      veiculo: v.id, apelido: this.nomes.get(v.id) ?? this.op.nomeRobo, lado: v.lado as Lado, robo: v.id !== this.eu.id, pontos: Math.round(v.pontos), total: Math.round(v.pontos), fichas: v.fichas, sessao: "",
    }));
    linhas.sort((a, b) => b.total - a.total);
    return { vencedor: f.vencedor, motivo: f.motivo, tempo: f.tempo, distancia: m.fugitivo?.s ?? 0, rodada: 1, ultima: true, linhas };
  }
  sair(): void {
    this.pausada = true;
  }
}
export { comandoVazio };
