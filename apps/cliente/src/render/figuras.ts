import type { Figura } from "./lote.ts";

/** Número da textura no shader para cada atlas. */
export const VAGA_ATLAS: Record<string, number> = {
  natureza: 1, objetos: 2, "cupe-corpo": 3, "viatura-corpo": 4, "cupe-vistas": 6, "viatura-vistas": 7, "cupe-extra": 8, transito: 9, "viatura-extra": 10,
};
export const T_MARCAS = 0;

export interface DadosSprites {
  atlas: { nome: string; w: number; h: number; aux: boolean; grupo: string }[];
  sprites: Record<string, { a: number; r: [number, number, number, number]; p: number; o: [number, number]; l?: Record<string, [number, number]> }>;
}
export interface DadosTexturas {
  marcas: Record<string, [number, number, number, number]>;
  fundos: Record<string, { w: number; h: number; camadas: { y: number; h: number; passo: number }[] }>;
}

export type Figuras = Record<string, Figura>;

export function montarFiguras(d: DadosSprites, placas: Figuras): Figuras {
  const f: Figuras = { ...placas };
  for (const [nome, s] of Object.entries(d.sprites)) {
    const a = d.atlas[s.a]!;
    const grande = a.grupo === "grande";
    const [x, y, w, h] = s.r;
    f[nome] = {
      t: grande ? 3 : VAGA_ATLAS[a.nome]!, u0: x / a.w, v0: y / a.h, u1: (x + w) / a.w, v1: (y + h) / a.h,
      l: w / s.p, h: h / s.p, ax: s.o[0] / s.p, ay: (h - s.o[1]) / s.p, pontos: s.l ?? {},
    };
  }
  return f;
}
/** Figuras deitadas no chão. Largura e comprimento são dados na hora de desenhar. */
export function montarMarcas(d: DadosTexturas): Figuras {
  const f: Figuras = {};
  for (const [nome, [x, y, w, h]] of Object.entries(d.marcas))
    f[nome] = { t: T_MARCAS, u0: (x + 0.5) / 2048, v0: (y + 0.5) / 1024, u1: (x + w - 0.5) / 2048, v1: (y + h - 0.5) / 1024, l: 1, h: 1, ax: 0.5, ay: 0.5, pontos: {} };
  return f;
}
