import { comandoVazio, type Comando, type Lado, type Modo } from "./tipos.ts";

/** Combinados entre cliente e servidor. */
export type LadoDesejado = Lado | "tanto";
export type FaseSala = "espera" | "contagem" | "corrida" | "resultado";

export interface OpcoesEntrada {
  apelido: string;
  modo: Modo;
  lado: LadoDesejado;
  cor: number;
  funcoes: number[];
  aparelho: "pc" | "celular";
}
export interface MsgInicio {
  semente: number;
  modo: Modo;
  meuVeiculo: number;
  rodada: number;
  comecaEm: number; // relógio do servidor (ms) da largada
  relogio: number; // relógio do servidor agora
  recomeco: boolean; // true quando a pessoa voltou no meio da corrida
  removidos: number[];
  itens: number[];
  fichas: number[];
}
export interface LinhaResultado {
  veiculo: number;
  apelido: string;
  lado: Lado;
  robo: boolean;
  pontos: number;
  total: number;
  fichas: number;
  sessao: string;
}
export interface MsgResultado {
  vencedor: Lado;
  motivo: string;
  tempo: number;
  distancia: number;
  rodada: number;
  ultima: boolean; // no duelo, a primeira rodada não é a última
  linhas: LinhaResultado[];
}

export const MENSAGENS = 5; // quantidade de mensagens rápidas prontas (os textos ficam em pt-BR.json)
export const CORES = 5; // cores do carro em fuga
export const LETRAS_CODIGO = "ABCDEFGHJKLMNPRSTUVXZ";
export const MAX_APELIDO = 14;

/** Comando compactado: [seq, volante, acel, freio, botões, usar] */
export function empacotar(c: Comando): number[] {
  const b = (c.mao ? 1 : 0) | (c.nitro ? 2 : 0) | (c.sirene ? 4 : 0) | (c.holofote ? 8 : 0);
  return [c.seq, Math.round(c.volante * 100), Math.round(c.acel * 100), Math.round(c.freio * 100), b, c.usar];
}
/** Lê um comando vindo da rede sem confiar em nada. Devolve null se for lixo. */
export function desempacotar(d: unknown): Comando | null {
  if (!Array.isArray(d) || d.length !== 6) return null;
  for (const n of d) if (typeof n !== "number" || !Number.isFinite(n)) return null;
  const [seq, v, a, f, b, u] = d as [number, number, number, number, number, number];
  const lim = (n: number, x: number, y: number) => Math.min(y, Math.max(x, n));
  const c = comandoVazio();
  c.seq = Math.trunc(seq);
  c.volante = lim(v / 100, -1, 1);
  c.acel = lim(a / 100, 0, 1);
  c.freio = lim(f / 100, 0, 1);
  c.mao = (b & 1) > 0;
  c.nitro = (b & 2) > 0;
  c.sirene = (b & 4) > 0;
  c.holofote = (b & 8) > 0;
  c.usar = lim(Math.trunc(u), -1, 3);
  return c;
}

/** O que o cliente enxerga depois de mandar: usado na previsão para arredondar igual ao servidor. */
export function arredondar(c: Comando): Comando {
  return desempacotar(empacotar(c))!;
}

const FEIOS = [
  "porra", "caralho", "merda", "bosta", "buceta", "piroca", "rola", "puta", "puto", "viado", "bicha", "arrombad", "cuzao", "cuzinho", "foder", "fodase", "foda", "otario",
  "corno", "vagabund", "retardad", "macaco", "nazi", "hitler", "estupr", "pedof", "fuck", "shit", "bitch", "nigg", "cunt", "dick", "asshole", "penis", "vagina", "xota", "xoxota", "punhet", "boquete",
];
/** Limpa o apelido: até 14 letras, sem símbolos estranhos e sem palavrão. */
export function limparApelido(bruto: unknown): string {
  let s = typeof bruto === "string" ? bruto : "";
  s = s.normalize("NFC").replace(/[^\p{L}\p{N} _.-]/gu, "").replace(/\s+/g, " ").trim();
  s = [...s].slice(0, MAX_APELIDO).join("").trim();
  const troca: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t" };
  const base = s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[013457]/g, (c) => troca[c]!).replace(/[^a-z]/g, "");
  const juntas = base.replace(/(.)\1+/g, "$1");
  if (FEIOS.some((f) => base.includes(f) || juntas.includes(f))) return "Motorista";
  return s || "Motorista";
}
