import type { Evento, Lado, MsgResultado } from "@fuga/regras";
import { progresso, salvarProgresso, type Desafio } from "../guardar.ts";
import type { Visual } from "../render/carros.ts";
import { T, com } from "../textos/texto.ts";
import type { Partida } from "./partida.ts";

/** Enfeites da garagem: preço em fichas. O primeiro de cada tipo é grátis. Nada aqui muda o desempenho. */
export const PRECOS: Record<keyof Visual, number[]> = {
  cor: [0, 60, 60, 90, 90],
  faixa: [0, 40, 40, 60, 60, 30],
  roda: [0, 50, 50, 70, 70],
  rastro: [0, 50, 50, 80, 120],
  adesivo: [0, 30, 30, 50, 50, 80],
};
export const tenho = (t: keyof Visual, i: number): boolean => (PRECOS[t][i] ?? 0) === 0 || progresso.tenho.includes(`${t}:${i}`);
export function comprar(t: keyof Visual, i: number): boolean {
  const p = PRECOS[t][i] ?? 0;
  if (tenho(t, i) || progresso.fichas < p) return false;
  progresso.fichas -= p;
  progresso.tenho.push(`${t}:${i}`);
  salvarProgresso();
  return true;
}

interface Modelo { id: string; texto: string; meta: number; premio: number; lado: Lado | "ambos" }
const FUGA: Modelo[] = [
  { id: "quase", texto: T.desafios.quase, meta: 20, premio: 30, lado: "fugitivo" },
  { id: "fichas", texto: T.desafios.fichas, meta: 60, premio: 30, lado: "fugitivo" },
  { id: "itens", texto: T.desafios.itens, meta: 10, premio: 25, lado: "fugitivo" },
  { id: "divisa", texto: T.desafios.divisa, meta: 1, premio: 40, lado: "fugitivo" },
  { id: "km", texto: T.desafios.km, meta: 25, premio: 35, lado: "fugitivo" },
  { id: "vacuo", texto: T.desafios.vacuo, meta: 8, premio: 30, lado: "fugitivo" },
  { id: "saltos", texto: T.desafios.saltos, meta: 5, premio: 25, lado: "fugitivo" },
];
const POLICIA: Modelo[] = [
  { id: "acertos", texto: T.desafios.acertos, meta: 5, premio: 35, lado: "policia" },
  { id: "captura", texto: T.desafios.captura, meta: 1, premio: 40, lado: "policia" },
  { id: "colado", texto: T.desafios.colado, meta: 60, premio: 30, lado: "policia" },
  { id: "usarFunc", texto: T.desafios.usarFunc, meta: 12, premio: 25, lado: "policia" },
];
const modelo = (id: string): Modelo => [...FUGA, ...POLICIA].find((m) => m.id === id) ?? FUGA[0]!;

function hoje(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
/** Três desafios por dia, iguais para todo mundo no mesmo dia; um deles é sempre de polícia. */
export function desafiosDoDia(): Desafio[] {
  const d = hoje();
  if (progresso.dia !== d || progresso.desafios.length !== 3) {
    let h = 7;
    for (const c of d) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
    const a = h % FUGA.length, b = (a + 1 + ((h >>> 8) % (FUGA.length - 1))) % FUGA.length;
    progresso.dia = d;
    progresso.desafios = [FUGA[a]!, FUGA[b]!, POLICIA[(h >>> 16) % POLICIA.length]!].map((m) => ({ id: m.id, feito: 0, ganhou: false }));
    salvarProgresso();
  }
  return progresso.desafios;
}
export function verDesafio(d: Desafio): { texto: string; feito: number; meta: number; premio: number; ganhou: boolean } {
  const m = modelo(d.id);
  return { texto: com(m.texto, { n: m.meta }), feito: Math.min(m.meta, Math.floor(d.feito)), meta: m.meta, premio: m.premio, ganhou: d.ganhou };
}

/** Conta o que aconteceu na corrida e entrega fichas no fim. */
export class Contador {
  private n: Record<string, number> = {};
  private s0 = -1;
  constructor() { desafiosDoDia(); }
  private mais(k: string, v = 1): void {
    this.n[k] = (this.n[k] ?? 0) + v;
  }
  evento(e: Evento, p: Partida): void {
    if (e.v !== p.eu.id) return;
    switch (e.t) {
      case "quase": this.mais("quase"); break;
      case "ficha": this.mais("fichas"); break;
      case "usou": this.mais("itens"); break;
      case "vacuo": this.mais("vacuo"); break;
      case "salto": this.mais("saltos"); break;
      case "acertou": this.mais("acertos"); break;
      case "func": this.mais("usarFunc"); break;
      default: break;
    }
  }
  passo(p: Partida, dt: number): void {
    if (p.contagem > 0 || p.fim) return;
    if (this.s0 < 0) this.s0 = p.eu.s;
    const f = p.mundo.fugitivo;
    if (p.eu.fug) this.n["km"] = (p.eu.s - this.s0) / 1000;
    else if (f && Math.abs(f.s - p.eu.s) < 40) this.mais("colado", dt);
  }
  /** Fecha a conta. Devolve as fichas ganhas e os desafios completados agora. */
  fechar(p: Partida, r: MsgResultado): { fichas: number; completos: string[]; recorde: boolean } {
    const linha = r.linhas.find((l) => l.veiculo === p.eu.id);
    const venceu = r.vencedor === p.eu.lado;
    if (venceu) this.mais(p.eu.fug ? "divisa" : "captura");
    let fichas = (linha?.fichas ?? 0) + Math.floor((linha?.pontos ?? 0) / 400) + (venceu ? 15 : 3);
    const completos: string[] = [];
    if (!p.treino) {
      for (const d of desafiosDoDia()) {
        if (d.ganhou) continue;
        d.feito += this.n[d.id] ?? 0;
        const m = modelo(d.id);
        if (d.feito >= m.meta) {
          d.ganhou = true;
          fichas += m.premio;
          completos.push(com(m.texto, { n: m.meta }));
        }
      }
      progresso.corridas++;
      if (venceu) progresso.vitorias++;
    } else fichas = Math.min(20, fichas);
    const pts = linha?.pontos ?? 0;
    let recorde = false;
    if (!p.treino) {
      const k = p.eu.fug ? "melhorFugitivo" : "melhorPolicia";
      recorde = pts > progresso[k];
      if (recorde) progresso[k] = pts;
      progresso.pontos += pts;
    } else progresso.treinou = true;
    progresso.fichas += fichas;
    salvarProgresso();
    return { fichas, completos, recorde };
  }
}
