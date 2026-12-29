/** Gerador de números com semente. Mesma semente, mesma sequência em qualquer aparelho. */
export class Sorteio {
  private a: number;
  constructor(semente: number) {
    this.a = (semente >>> 0) || 1;
    for (let i = 0; i < 4; i++) this.n();
  }
  /** 0 <= n < 1 */
  n(): number {
    this.a = (this.a + 0x6d2b79f5) >>> 0;
    let t = this.a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  entre(a: number, b: number): number {
    return a + (b - a) * this.n();
  }
  inteiro(a: number, b: number): number {
    return Math.floor(this.entre(a, b + 1));
  }
  chance(p: number): boolean {
    return this.n() < p;
  }
  um<T>(lista: readonly T[]): T {
    return lista[Math.floor(this.n() * lista.length)]!;
  }
  /** Escolha com pesos: [[valor, peso], ...] */
  peso<T>(lista: readonly (readonly [T, number])[]): T {
    let total = 0;
    for (const [, p] of lista) total += p;
    let r = this.n() * total;
    for (const [v, p] of lista) {
      r -= p;
      if (r <= 0) return v;
    }
    return lista[lista.length - 1]![0];
  }
  estado(): number {
    return this.a;
  }
}

/** Mistura números em uma semente nova. */
export function misturar(...n: number[]): number {
  let h = 2166136261;
  for (const v of n) {
    h ^= v | 0;
    h = Math.imul(h, 16777619);
    h ^= h >>> 13;
  }
  return h >>> 0;
}
