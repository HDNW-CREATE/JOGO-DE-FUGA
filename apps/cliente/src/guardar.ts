import { limparApelido, type Nivel } from "@fuga/regras";
import type { Visual } from "./render/carros.ts";
import type { Acao } from "./entrada/teclado.ts";
import { TECLAS_PADRAO } from "./entrada/teclado.ts";

/** Guarda tudo no aparelho. Se o navegador bloquear, o jogo segue normalmente, só não lembra depois. */
const CHAVE = "fuga-na-serra";
let memoria: Record<string, string> = {};
export let podeGuardar = true;

function ler(k: string): string | null {
  try {
    return localStorage.getItem(`${CHAVE}:${k}`);
  } catch {
    podeGuardar = false;
    return memoria[k] ?? null;
  }
}
function escrever(k: string, v: string): void {
  memoria[k] = v;
  try {
    localStorage.setItem(`${CHAVE}:${k}`, v);
  } catch {
    podeGuardar = false;
  }
}
/** para a sessão atual (voltar para a sala depois de recarregar a página) */
export const sessao = {
  ler(k: string): string | null {
    try { return sessionStorage.getItem(`${CHAVE}:${k}`); } catch { return null; }
  },
  por(k: string, v: string | null): void {
    try {
      if (v === null) sessionStorage.removeItem(`${CHAVE}:${k}`);
      else sessionStorage.setItem(`${CHAVE}:${k}`, v);
    } catch { /* segue sem lembrar */ }
  },
};

export type Direcao = "volante" | "lados" | "inclinacao";
export interface PosBotao { x: number; y: number; e: number }
export interface Preferencias {
  apelido: string;
  layout: "auto" | "pc" | "celular";
  camera: "perto" | "normal" | "longe";
  nivel: Nivel;
  tremor: boolean;
  menosMovimento: "auto" | "sim" | "nao";
  sireneFixa: boolean;
  daltonico: boolean;
  escala: number;
  volGeral: number; volMusica: number; volEfeitos: number; volSirene: number;
  teclas: Record<Acao, string[]>;
  autoAcelerarPC: boolean;
  direcao: Direcao;
  sensibilidade: number;
  sensInclinacao: number;
  zeroInclinacao: number;
  ajuda: boolean;
  canhoto: boolean;
  vibrar: boolean;
  botoes: Record<string, PosBotao>;
  qualidade: "auto" | "alta" | "media" | "baixa";
  mostrarFps: boolean;
}
export const PADRAO: Preferencias = {
  apelido: "", layout: "auto", camera: "normal", nivel: "normal", tremor: true, menosMovimento: "auto", sireneFixa: false, daltonico: false, escala: 1,
  volGeral: 0.8, volMusica: 0.55, volEfeitos: 0.8, volSirene: 0.6, teclas: TECLAS_PADRAO, autoAcelerarPC: false,
  direcao: "volante", sensibilidade: 1, sensInclinacao: 1, zeroInclinacao: 0, ajuda: true, canhoto: false, vibrar: true, botoes: {}, qualidade: "auto", mostrarFps: false,
};

export interface Desafio { id: string; feito: number; ganhou: boolean }
export interface Progresso {
  pontos: number;
  fichas: number;
  corridas: number;
  vitorias: number;
  melhorFugitivo: number;
  melhorPolicia: number;
  tenho: string[]; // enfeites liberados: "cor:1", "faixa:2"...
  visual: Visual;
  funcoes: number[];
  dia: string;
  desafios: Desafio[];
  treinou: boolean;
}
const NOVO: Progresso = {
  pontos: 0, fichas: 0, corridas: 0, vitorias: 0, melhorFugitivo: 0, melhorPolicia: 0, tenho: ["cor:0", "roda:0", "faixa:0", "rastro:0", "adesivo:0"],
  visual: { cor: 0, roda: 0, faixa: 0, rastro: 0, adesivo: 0 }, funcoes: [0, 1, 2, 3], dia: "", desafios: [], treinou: false,
};

/** Junta o que estava salvo com o padrão, ignorando o que tiver tipo errado. */
function juntar<T extends object>(padrao: T, salvo: unknown): T {
  const r = structuredClone(padrao);
  if (typeof salvo !== "object" || !salvo) return r;
  for (const k of Object.keys(padrao) as (keyof T)[]) {
    const v = (salvo as T)[k];
    if (v === undefined || v === null || typeof v !== typeof padrao[k] || Array.isArray(v) !== Array.isArray(padrao[k])) continue;
    if (typeof v === "number" && !Number.isFinite(v)) continue;
    if (typeof v === "object" && !Array.isArray(v)) r[k] = { ...(padrao[k] as object), ...(v as object) } as T[keyof T];
    else r[k] = v;
  }
  return r;
}
function carregar<T extends object>(k: string, padrao: T): T {
  const t = ler(k);
  if (!t) return structuredClone(padrao);
  try {
    return juntar(padrao, JSON.parse(t));
  } catch {
    return structuredClone(padrao);
  }
}

export const prefs: Preferencias = carregar("preferencias", PADRAO);
prefs.apelido = prefs.apelido ? limparApelido(prefs.apelido) : "";
export const progresso: Progresso = carregar("progresso", NOVO);

export function salvarPrefs(): void {
  escrever("preferencias", JSON.stringify(prefs));
}
export function salvarProgresso(): void {
  escrever("progresso", JSON.stringify(progresso));
}
export function restaurarPrefs(): void {
  Object.assign(prefs, structuredClone(PADRAO), { apelido: prefs.apelido });
  salvarPrefs();
}
export function menosMovimento(): boolean {
  if (prefs.menosMovimento !== "auto") return prefs.menosMovimento === "sim";
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}
