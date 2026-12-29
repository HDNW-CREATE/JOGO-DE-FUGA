import base from "../../../configuracao.json";

/** Nome, cores e câmera. O arquivo configuracao.json pode ser trocado sem montar o jogo de novo. */
export type Config = typeof base;
export let CFG: Config = base;

export async function lerConfig(): Promise<void> {
  try {
    const r = await fetch("configuracao.json", { cache: "no-cache" });
    if (!r.ok) return;
    const j = (await r.json()) as Partial<Config>;
    CFG = { ...base, ...j, camera: { ...base.camera, ...(j.camera ?? {}) }, coresDoCarro: j.coresDoCarro ?? base.coresDoCarro };
  } catch {
    // sem servidor: vale o que veio dentro do jogo
  }
}
export function corHex(h: string): [number, number, number] {
  const n = parseInt(h.replace("#", ""), 16) || 0xf26a10;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export const nomesCores = (): string[] => Object.keys(CFG.coresDoCarro);
export const coresCarro = (): string[] => Object.values(CFG.coresDoCarro);
