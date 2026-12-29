/** As 12 técnicas visuais. Cada uma tem força de 0 a 1 e um liga/desliga (veja ?debug=1). */
export const TECNICAS = [
  "ruido", "normais", "rugosidade", "oclusao", "ceu", "sombras", "reflexo", "dispersao", "particulas", "volumetrica", "desfoque", "cor",
] as const;
export type Tecnica = (typeof TECNICAS)[number];

export class Tecnicas {
  readonly forca: Record<Tecnica, number>;
  readonly ligada: Record<Tecnica, boolean>;
  /** desligadas pelo controle automático de desempenho */
  readonly poupada: Partial<Record<Tecnica, boolean>> = {};
  constructor() {
    this.forca = Object.fromEntries(TECNICAS.map((t) => [t, 1])) as Record<Tecnica, number>;
    this.ligada = Object.fromEntries(TECNICAS.map((t) => [t, true])) as Record<Tecnica, boolean>;
  }
  de(t: Tecnica): number {
    return this.ligada[t] && !this.poupada[t] ? this.forca[t] : 0;
  }
}
