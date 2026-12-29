import T from "./pt-BR.json";

export { T };
/** Troca {nome} pelo valor. */
export function com(t: string, d: Record<string, string | number>): string {
  return t.replace(/\{(\w+)\}/g, (m, k: string) => (d[k] !== undefined ? String(d[k]) : m));
}
export const numero = (n: number, casas = 0): string => n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
export function relogio(s: number): string {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}
