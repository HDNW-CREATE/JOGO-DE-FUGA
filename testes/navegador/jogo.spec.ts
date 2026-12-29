import { expect, test, type Page } from "@playwright/test";
import { abrir, largar } from "../apoio/navegador.ts";

// cada prova fecha as próprias janelas; senão elas continuam rodando e pesando nas seguintes
test.afterEach(async ({ browser }) => { for (const c of browser.contexts()) await c.close(); });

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
for (const celular of [false, true])
  test(`treino no ${celular ? "celular" : "computador"}: as oito lições aparecem e a pista termina`, async ({ browser }) => {
    const { p, erros } = await abrir(browser, celular ? { w: 800, h: 360, celular } : { w: 1366, h: 768 });
    const b = p.getByRole("button", { name: "Treino" });
    await (celular ? b.tap() : b.click());
    await largar(p);
    const vistas = new Set<string>();
    for (let s = 60; s < 3100; s += 80) {
      await p.evaluate((q) => { const e = (window as any).fuga.partida.eu; e.s = e.as = q; e.resist = 100; }, s);
      await p.waitForTimeout(60);
      const t = (await p.locator(".instrutor p").innerText()).trim();
      expect(t).not.toMatch(/[{}]|undefined/);
      vistas.add(t);
    }
    expect(vistas.size).toBe(8);
    await p.evaluate(() => { const m = (window as any).fuga.partida.mundo; m.fugitivo.s = m.pista.comprimento - 40; });
    await expect(p.locator('html[data-tela="resultado"]')).toHaveCount(1, { timeout: 15000 });
    expect(erros).toEqual([]);
  });
test("controle de videogame: escolhe no menu, acelera, vira e usa nitro", async ({ browser }) => {
  const { p, erros } = await abrir(browser, { w: 1366, h: 768 });
  await p.evaluate(() => {
    const pad = { id: "teste", index: 0, connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
    (window as any).pad = pad;
    navigator.getGamepads = () => [pad as unknown as Gamepad, null, null, null];
  });
  const botao = (i: number, v: number) => p.evaluate(([n, x]) => { (window as any).pad.buttons[n!] = { pressed: x! > 0, touched: x! > 0, value: x }; }, [i, v]);
  await botao(0, 1);
  await expect(p.locator('html[data-tela="lado"]')).toHaveCount(1);
  await botao(0, 0);
  await p.evaluate(() => (window as any).fuga.jogarSolo("fuga", "facil"));
  await largar(p);
  await p.evaluate(() => { const e = (window as any).fuga.partida.eu; e.nitro = 100; e.x = e.ax = 0; });
  await botao(7, 1);
  await botao(0, 1);
  await p.evaluate(() => { (window as any).pad.axes[0] = 0.9; });
  await p.waitForTimeout(600);
  const r = await p.evaluate(() => { const e = (window as any).fuga.partida.eu; return { x: e.x, n: e.nitroLigado, a: e.acelerando }; });
  expect(r.x).toBeGreaterThan(0.4);
  expect(r.n).toBe(1);
  expect(r.a).toBe(1);
  expect(erros).toEqual([]);
});
test("o som sai de verdade: motor o tempo todo, sirene mais alta de perto, volume zero cala tudo", async ({ browser }) => {
  const preparar = async (prefs: Record<string, unknown>): Promise<Page> => {
    const { p } = await abrir(browser, { w: 1366, h: 768, prefs });
    await p.evaluate(() => (window as any).fuga.jogarSolo("fuga", "facil"));
    await largar(p);
    return p;
  };
  /** média do som em um canal da mesa, medida no próprio navegador */
  const ouvir = (p: Page, canal: "geral" | "efeitos" | "sirene") => p.evaluate(async (c) => {
    const m = (window as any).fuga.som.m, a = m.ctx.createAnalyser() as AnalyserNode;
    a.fftSize = 2048;
    m[c].connect(a);
    await new Promise((r) => setTimeout(r, 300));
    const d = new Float32Array(a.fftSize);
    let soma = 0, n = 0;
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 40));
      a.getFloatTimeDomainData(d);
      for (const v of d) { soma += v * v; n++; }
    }
    m[c].disconnect(a);
    return { ligado: m.ctx.state === "running", media: Math.sqrt(soma / n) };
  }, canal);
  const distancia = (p: Page, d: number) => p.evaluate((m) => {
    const w = window as any, q = w.fuga.partida, l = q.mundo.veiculos.filter((o: any) => !o.fug);
    clearInterval(w.segura);
    w.segura = setInterval(() => { l.forEach((v: any, i: number) => { v.s = v.as = q.eu.s - m - i * 400; v.sirene = 1; }); q.eu.resist = 100; }, 8);
  }, d);
  const p = await preparar({});
  await distancia(p, 250);
  const motor = await ouvir(p, "efeitos"), longe = await ouvir(p, "sirene");
  await distancia(p, 10);
  const perto = await ouvir(p, "sirene");
  expect(motor.ligado).toBe(true);
  expect(motor.media).toBeGreaterThan(0.005);
  expect(perto.media).toBeGreaterThan(longe.media * 1.5);
  const mudo = await preparar({ volGeral: 0 });
  expect((await ouvir(mudo, "geral")).media).toBeLessThan(0.0005);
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
