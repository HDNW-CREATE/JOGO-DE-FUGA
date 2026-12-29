/** Todos os ícones do jogo são arquivos SVG em src/icones. */
const arquivos = import.meta.glob("../icones/*.svg", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const SVG: Record<string, string> = {};
for (const [k, v] of Object.entries(arquivos)) SVG[k.slice(k.lastIndexOf("/") + 1, -4)] = v;

export type NomeIcone = string;
export function icone(nome: NomeIcone, classe = ""): string {
  const s = SVG[nome] ?? SVG["alerta"]!;
  return s.replace("<svg ", `<svg class="ic ${classe}" aria-hidden="true" focusable="false" `);
}
/** O mesmo desenho, para usar em canvas. */
export function caminho(nome: NomeIcone): Path2D {
  const d = /\sd="([^"]+)"/.exec(SVG[nome] ?? SVG["alerta"]!)![1]!;
  return new Path2D(d);
}
export const ICONE_ITEM = ["", "nitro", "blindagem", "reparo", "fumaca", "oleo", "pulso", "ima", "todoTerreno", "bloqueador", "isca", "reforcado", "reflexo"] as const;
export const ICONE_FUNCAO = ["turbo", "toque", "pregos", "bloqueio", "helicoptero", "drone", "pulsoMira", "gancho", "reforco", "barreiraMovel", "semaforo", "blindagemTatica"] as const;
