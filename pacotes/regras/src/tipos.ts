export type Lado = "fugitivo" | "policia";
export type Nivel = "facil" | "normal" | "dificil";
export type Modo = "fuga" | "patrulha" | "duelo" | "operacao" | "treino";

/** Comando enviado pelo jogador. É só isto que o cliente pode mandar. */
export interface Comando {
  seq: number;
  volante: number; // -1 esquerda, 1 direita
  acel: number; // 0 a 1
  freio: number; // 0 a 1
  mao: boolean; // freio de mão
  nitro: boolean;
  usar: number; // -1 nada, 0 a 3 item ou função
  sirene: boolean;
  holofote: boolean;
}
export function comandoVazio(): Comando {
  return { seq: 0, volante: 0, acel: 1, freio: 0, mao: false, nitro: false, usar: -1, sirene: true, holofote: false };
}

export const OBST = [
  "lama", "poca", "oleo", "buraco", "areia", "cone", "barreira", "cavalete", "tronco", "pedra", "galhos",
  "quebraMolas", "caixa", "fio", "rampa", "placaObra", "setaObra", "placaAviso", "bloqueio", "pregos",
] as const;
export type TipoObst = (typeof OBST)[number];

export interface Obstaculo {
  id: number;
  tipo: TipoObst;
  s: number;
  x: number;
  larg: number; // largura total
  comp: number; // comprimento total
  /** dado extra: lado da pedra, variante da imagem, tipo de placa */
  dado: number;
}

export type TipoZona = "obras" | "neblina" | "vento" | "atalho" | "oficina" | "tunel" | "ponte" | "chuva";
export interface Zona {
  tipo: TipoZona;
  s0: number;
  s1: number;
  /** lado (-1/1), faixas fechadas ou direção do vento */
  dado: number;
}

export const ITENS = [
  "nenhum", "nitro", "blindagem", "reparo", "fumaca", "oleo", "pulso", "ima", "todoTerreno", "bloqueador", "isca", "reforcado", "reflexo",
] as const;
export type TipoItem = (typeof ITENS)[number];

export const FUNCOES = [
  "turbo", "toque", "pregos", "bloqueio", "helicoptero", "drone", "pulso", "gancho", "reforco", "barreiraMovel", "semaforo", "blindagem",
] as const;
export type TipoFuncao = (typeof FUNCOES)[number];

export interface ItemPista {
  id: number;
  s: number;
  x: number;
  tipo: number; // índice em ITENS
}
export interface Ficha {
  id: number;
  s: number;
  x: number;
}

export const TRANSITO = ["hatch", "seda", "suv", "picape", "furgao", "moto", "microonibus", "onibus", "bau", "carga"] as const;
export type TipoTransito = (typeof TRANSITO)[number];
/** largura, comprimento e classe de dano de cada veículo de trânsito */
export const DADOS_TRANSITO: Record<TipoTransito, { l: number; c: number; classe: "moto" | "leve" | "medio" | "pesado"; grande: boolean }> = {
  hatch: { l: 1.7, c: 3.9, classe: "leve", grande: false },
  seda: { l: 1.75, c: 4.5, classe: "leve", grande: false },
  suv: { l: 1.85, c: 4.5, classe: "medio", grande: false },
  picape: { l: 1.9, c: 5.2, classe: "medio", grande: false },
  furgao: { l: 2.0, c: 5.4, classe: "medio", grande: true },
  moto: { l: 0.8, c: 2.1, classe: "moto", grande: false },
  microonibus: { l: 2.15, c: 7.2, classe: "pesado", grande: true },
  onibus: { l: 2.5, c: 11.5, classe: "pesado", grande: true },
  bau: { l: 2.45, c: 8.6, classe: "pesado", grande: true },
  carga: { l: 2.45, c: 9, classe: "pesado", grande: true },
};
export interface PlanoTransito {
  id: number;
  s: number;
  faixa: number;
  tipo: number; // índice em TRANSITO
  cor: number;
  v: number;
}

/** Tipos de evento que as regras avisam para o som, os efeitos e a rede. */
export type TipoEvento =
  | "batida" | "raspar" | "lama" | "poca" | "oleo" | "buraco" | "areia" | "cone" | "cavalete" | "tronco" | "barreira" | "pedra" | "pedraCaindo"
  | "galhos" | "salto" | "pouso" | "caixa" | "caixaCaiu" | "fio" | "quase" | "vacuo" | "item" | "usou" | "ficha" | "reparou" | "oficina" | "escudo"
  | "nitro" | "func" | "avisoFunc" | "acertou" | "escapou" | "pregos" | "bloqueio" | "rodopio" | "destruido" | "voltou" | "cerco" | "fim"
  | "mensagem" | "negado" | "atalho" | "trecho" | "itemApagado" | "transito";
export interface Evento {
  t: TipoEvento;
  v: number; // veículo principal (-1 = nenhum)
  a: number; // dado extra
  b: number; // dado extra
  s: number;
  x: number;
}

export type MotivoFim = "divisa" | "cerco" | "destruido" | "parado" | "desistiu";
export interface Fim {
  vencedor: Lado;
  motivo: MotivoFim;
  tempo: number;
}

/** Centro lateral de cada faixa. */
export const FAIXAS = [-5.25, -1.75, 1.75, 5.25] as const;
export const limitar = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const mixar = (a: number, b: number, t: number): number => a + (b - a) * t;
export const suave = (a: number, b: number, v: number): number => {
  const t = limitar((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export function faixaDe(x: number): number {
  return limitar(Math.floor((x + 7) / 3.5), 0, 3);
}
