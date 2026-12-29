import { expect, test } from "@playwright/test";
import { abrir, largar } from "../apoio/navegador.ts";

test("três corridas seguidas, vencendo e perdendo dos dois lados, sem erro no console", async ({ browser }) => {
  const { p, erros } = await abrir(browser, { w: 1366, h: 768 });
  const fim = async (como: "divisa" | "destruido"): Promise<string> => {
    await largar(p);
    await p.evaluate((c) => {
      const m = (window as any).fuga.partida.mundo, f = m.fugitivo;
      if (c === "divisa") f.s = f.as = m.pista.comprimento - 40;
      else { f.inv = 0; f.tBlind = 0; m.danificar(f, 999); }
    }, como);
    await expect(p.locator('html[data-tela="resultado"]')).toHaveCount(1, { timeout: 15000 });
    return (await p.locator(".tela h1").first().innerText()).trim();
  };
  await p.evaluate(() => (window as any).fuga.jogarSolo("fuga", "facil"));
  expect(await fim("divisa")).toBe("Você venceu");
  await p.getByRole("button", { name: "Jogar de novo" }).click();
  expect(await fim("destruido")).toBe("Você perdeu");
  await p.getByRole("button", { name: "Trocar de lado" }).click();
  expect(await fim("destruido")).toBe("Você venceu");
  await p.getByRole("button", { name: "Jogar de novo" }).click();
  expect(await fim("divisa")).toBe("Você perdeu");
  await p.getByRole("button", { name: "Menu" }).click();
  await expect(p.locator('html[data-tela="menu"]')).toHaveCount(1);
  expect(erros).toEqual([]);
});
test("PC só com teclado: do menu até dirigir, usar nitro, pausar e voltar", async ({ browser }) => {
  const { p, erros } = await abrir(browser, { w: 1366, h: 768 });
  await expect(p.locator('html[data-tela="menu"]')).toHaveCount(1);
  await p.keyboard.press("Enter"); // jogar
  await expect(p.locator('html[data-tela="lado"]')).toHaveCount(1);
  for (let i = 0; i < 12 && !(await p.evaluate(() => (window as any).fuga.partida)); i++) {
    await p.keyboard.press("Enter");
    await p.waitForTimeout(150);
    if (!(await p.evaluate(() => (window as any).fuga.partida))) await p.keyboard.press("ArrowDown");
  }
  await largar(p);
  await p.keyboard.down("KeyW");
  const x0 = await p.evaluate(() => (window as any).fuga.partida.eu.x);
  await p.keyboard.down("KeyD");
  await p.waitForTimeout(700);
  await p.keyboard.up("KeyD");
  expect(await p.evaluate(() => (window as any).fuga.partida.eu.x)).toBeGreaterThan(x0 + 0.5);
  await p.evaluate(() => { const e = (window as any).fuga.partida.eu; e.nitro = 100; });
  await p.keyboard.down("ShiftLeft");
  await p.waitForFunction(() => (window as any).fuga.partida.eu.nitroLigado || !(window as any).fuga.partida.eu.fug, null, { timeout: 5000 });
  await p.keyboard.up("ShiftLeft");
  await p.keyboard.press("Escape");
  await expect(p.locator('html[data-tela="pausa"]')).toHaveCount(1);
  const s = await p.evaluate(() => (window as any).fuga.partida.eu.s);
  await p.waitForTimeout(400);
  expect(await p.evaluate(() => (window as any).fuga.partida.eu.s)).toBe(s);
  await p.keyboard.press("Escape");
  await p.waitForFunction((a) => (window as any).fuga.partida.eu.s > a + 5, s);
  expect(erros).toEqual([]);
});
for (const canhoto of [false, true])
  test(`celular${canhoto ? " (canhoto)" : ""}: virar, nitro e item ao mesmo tempo, com três dedos`, async ({ browser }) => {
    const { p, cx, erros } = await abrir(browser, { w: 800, h: 360, celular: true, prefs: { canhoto, ajuda: false } });
    await p.evaluate(() => (window as any).fuga.jogarSolo("fuga", "facil"));
    await largar(p);
    await p.evaluate(() => { const e = (window as any).fuga.partida.eu; e.nitro = 100; e.item0 = 2; e.x = e.ax = 0; });
    const meio = async (sel: string): Promise<{ x: number; y: number }> => { const r = (await p.locator(sel).boundingBox())!; return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
    const v = await meio(".trilho-volante"), n = await meio(".b-nitro"), u = await meio(".b-uso >> nth=0");
    const t = await cx.newCDPSession(p);
    const dedo = (q: { x: number; y: number }, id: number) => ({ x: q.x, y: q.y, id });
    await t.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [dedo(v, 1)] });
    await t.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [dedo({ x: v.x + 60, y: v.y }, 1)] });
    await t.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [dedo({ x: v.x + 60, y: v.y }, 1), dedo(n, 2)] });
    await p.waitForTimeout(250);
    await t.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [dedo({ x: v.x + 60, y: v.y }, 1), dedo(n, 2), dedo(u, 3)] });
    await p.waitForTimeout(250);
    const r = await p.evaluate(() => { const e = (window as any).fuga.partida.eu; return { x: e.x, volante: e.volante, nitro: e.nitroLigado, blind: e.tBlind, item: e.item0 }; });
    expect(r.volante).toBeGreaterThan(0.5);
    expect(r.x).toBeGreaterThan(0.2);
    expect(r.nitro).toBe(1);
    expect(r.item).toBe(0);
    expect(r.blind).toBeGreaterThan(4);
    await t.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await p.waitForTimeout(200);
    expect(await p.evaluate(() => (window as any).fuga.partida.eu.volante)).toBe(0);
    expect(erros).toEqual([]);
  });
test("treino abre, ensina e termina", async ({ browser }) => {
  const { p, erros } = await abrir(browser, { w: 800, h: 360, celular: true });
  await p.getByRole("button", { name: "Treino" }).tap();
  await largar(p);
  await expect(p.locator(".instrutor")).toBeVisible();
  await p.evaluate(() => { const m = (window as any).fuga.partida.mundo; m.fugitivo.s = m.pista.comprimento - 40; });
  await expect(p.locator('html[data-tela="resultado"]')).toHaveCount(1, { timeout: 15000 });
  expect(erros).toEqual([]);
});
test("sem armazenamento no navegador o jogo ainda abre e corre", async ({ browser }) => {
  const cx = await browser.newContext({ viewport: { width: 1000, height: 600 } });
  const p = await cx.newPage();
  const erros: string[] = [];
  p.on("pageerror", (e) => erros.push(e.message));
  await p.addInitScript(() => { for (const n of ["localStorage", "sessionStorage"]) Object.defineProperty(window, n, { get() { throw new Error("bloqueado"); } }); });
  await p.goto("/?debug=1");
  await p.waitForSelector("#inicio.pronto", { timeout: 60000 });
  await p.keyboard.press("Enter");
  await p.evaluate(() => { const f = (window as any).fuga; f.cena.desenhar = () => undefined; f.jogarSolo("fuga", "facil"); });
  await largar(p);
  expect(erros).toEqual([]);
});
