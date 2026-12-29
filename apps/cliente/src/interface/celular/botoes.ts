import { prefs, type PosBotao } from "../../guardar.ts";

export type IdBotao = "nitro" | "freio" | "u0" | "u1" | "u2" | "u3" | "tras" | "sirene" | "holofote" | "mensagem" | "pausa";
export interface Padrao { x: number; y: number; d: number; canto: "dir" | "esq"; alto?: boolean }

/**
 * Lugar de cada botão, em pontos, contando do canto da tela até o centro do botão.
 * A conta entre centros garante 10 px de folga e nenhum botão tem menos de 56 px.
 */
export const PADROES: Record<IdBotao, Padrao> = {
  nitro: { x: 76, y: 78, d: 108, canto: "dir" },
  freio: { x: 184, y: 54, d: 76, canto: "dir" },
  u0: { x: 176, y: 138, d: 64, canto: "dir" },
  u1: { x: 116, y: 188, d: 64, canto: "dir" },
  u2: { x: 40, y: 190, d: 64, canto: "dir" },
  u3: { x: 40, y: 190, d: 64, canto: "dir" },
  tras: { x: 38, y: 118, d: 58, canto: "esq", alto: true },
  sirene: { x: 110, y: 118, d: 58, canto: "esq", alto: true },
  holofote: { x: 38, y: 190, d: 58, canto: "esq", alto: true },
  mensagem: { x: 110, y: 190, d: 58, canto: "esq", alto: true },
  pausa: { x: 36, y: 36, d: 58, canto: "dir", alto: true },
};
/** Na polícia, a primeira função ocupa o botão grande e as outras três ficam no arco. */
export function padraoDe(id: IdBotao, fug: boolean): Padrao {
  if (!fug) {
    if (id === "u0") return PADROES.nitro;
    if (id === "u1") return PADROES.u0;
    if (id === "u2") return PADROES.u1;
    if (id === "u3") return PADROES.u2;
  }
  return PADROES[id];
}
/** tamanho da interface no celular: acompanha a altura da tela, sem deixar os botões menores que 56 px */
export function escalaCelular(l: number, a: number): number {
  return Math.max(0.94, Math.min(1.5, a / 372, l / 690)) * Math.max(1, prefs.escala);
}
/** o mesmo para os botões, parando de crescer quando uma coluna encostaria no botão de pausa ou no volante */
export function escalaBotoes(l: number, a: number): number {
  return Math.min(escalaCelular(l, a), Math.max(0.94, (a - 4) / 314));
}
export function lugar(id: IdBotao, fug: boolean): PosBotao & Padrao {
  const p = padraoDe(id, fug), g = prefs.botoes[(fug ? "f:" : "p:") + id];
  return { ...p, x: g?.x ?? p.x, y: g?.y ?? p.y, e: g?.e ?? 1 };
}
