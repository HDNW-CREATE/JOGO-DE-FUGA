import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";

export interface Janela { p: Page; cx: BrowserContext; erros: string[] }

/**
 * Abre o jogo e passa da tela de abertura. Sem placa de vídeo o desenho sai a 2 quadros por segundo;
 * por isso `desenha: false` pula só a imagem: regras, toques, telas e rede rodam normalmente.
 */
export async function abrir(b: Browser, op: { w: number; h: number; celular?: boolean; url?: string; desenha?: boolean; prefs?: Record<string, unknown> }): Promise<Janela> {
  const cx = await b.newContext({ viewport: { width: op.w, height: op.h }, hasTouch: !!op.celular, isMobile: !!op.celular, deviceScaleFactor: 1 });
  const p = await cx.newPage();
  const erros: string[] = [];
  p.on("console", (m) => { if (m.type() === "error") erros.push(m.text()); });
  p.on("pageerror", (e) => erros.push(e.stack ?? e.message));
  await p.addInitScript((q) => { if (!localStorage.getItem("fuga-na-serra:preferencias")) localStorage.setItem("fuga-na-serra:preferencias", JSON.stringify({ qualidade: "baixa", ...q })); }, op.prefs ?? {});
  await p.goto(op.url ?? "/?debug=1");
  await p.waitForSelector("#inicio.pronto", { timeout: 60000 });
  if (op.celular) await p.locator("#inicio").tap({ position: { x: 20, y: 20 } });
  else await p.keyboard.press("Enter");
  await p.evaluate((d) => {
    const f = (window as any).fuga;
    f.depurador.el.hidden = true;
    f.__desenhar = f.cena.desenhar.bind(f.cena);
    if (!d) f.cena.desenhar = () => undefined;
  }, !!op.desenha);
  await expect(p.locator("#inicio")).toHaveCount(0);
  return { p, cx, erros };
}
/** espera a corrida começar de verdade, pulando a contagem */
export async function largar(p: Page): Promise<void> {
  await p.waitForFunction(() => (window as any).fuga.partida);
  await p.evaluate(() => { (window as any).fuga.partida.contagem = 0; });
  await p.waitForFunction(() => (window as any).fuga.partida.mundo.tempo > 0.2);
}
export interface Caixa { nome: string; x: number; y: number; w: number; h: number; redondo: boolean }
/** botões visíveis de fato (dentro da área que rola) */
export const caixas = (p: Page, sel: string): Promise<Caixa[]> =>
  p.evaluate((s) => [...document.querySelectorAll<HTMLElement>(s)].filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((e) => {
    const r = e.getBoundingClientRect();
    return { nome: (e.getAttribute("aria-label") || e.innerText || e.className).replace(/\s+/g, " ").slice(0, 30), x: r.x, y: r.y, w: r.width, h: r.height, redondo: e.classList.contains("bt-toque") };
  }).filter((r) => r.w > 0 && r.h > 0), sel);
export function sobrepostas(l: Caixa[], folga = 0): string[] {
  const r: string[] = [];
  for (let i = 0; i < l.length; i++)
    for (let j = i + 1; j < l.length; j++) {
      const a = l[i]!, b = l[j]!;
      if (a.x + a.w + folga > b.x + 0.6 && b.x + b.w + folga > a.x + 0.6 && a.y + a.h + folga > b.y + 0.6 && b.y + b.h + folga > a.y + 0.6) r.push(`${a.nome} × ${b.nome}`);
    }
  return r;
}
/** botões de oito lados do celular: distância de verdade entre as bordas */
export function encostados(l: Caixa[], minimo: number): string[] {
  const lados = (c: Caixa): [number, number][] => [[0.27, 0], [0.73, 0], [1, 0.27], [1, 0.73], [0.73, 1], [0.27, 1], [0, 0.73], [0, 0.27]].map(([x, y]) => [c.x + x! * c.w, c.y + y! * c.h]);
  const ate = (p: [number, number], a: [number, number], b: [number, number]): number => {
    const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  };
  const r: string[] = [];
  for (let i = 0; i < l.length; i++)
    for (let j = i + 1; j < l.length; j++) {
      const a = lados(l[i]!), b = lados(l[j]!);
      let d = Infinity;
      for (let k = 0; k < 8; k++) for (let n = 0; n < 8; n++) d = Math.min(d, ate(a[k]!, b[n]!, b[(n + 1) % 8]!), ate(b[n]!, a[k]!, a[(k + 1) % 8]!));
      // um por cima do outro: os centros ficam mais perto que a metade das larguras
      if (Math.hypot(l[i]!.x + l[i]!.w / 2 - l[j]!.x - l[j]!.w / 2, l[i]!.y + l[i]!.h / 2 - l[j]!.y - l[j]!.h / 2) < (l[i]!.w + l[j]!.w) / 2) d = 0;
      if (d < minimo) r.push(`${l[i]!.nome} × ${l[j]!.nome}: ${d.toFixed(1)} px`);
    }
  return r;
}
