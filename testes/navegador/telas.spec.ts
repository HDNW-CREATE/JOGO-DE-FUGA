import { expect, test } from "@playwright/test";
import { abrir, caixas, encostados, largar, sobrepostas } from "../apoio/navegador.ts";

// cada prova fecha as próprias janelas; senão elas continuam rodando e pesando nas seguintes
test.afterEach(async ({ browser }) => { for (const c of browser.contexts()) await c.close(); });

const TAMANHOS = [
  { w: 1920, h: 1080, celular: false }, { w: 1366, h: 768, celular: false },
  { w: 800, h: 360, celular: true }, { w: 667, h: 375, celular: true },
];
for (const t of TAMANHOS) {
  const nome = `${t.w}x${t.h}`;
  test(`${nome}: painel da corrida sem nada por cima de nada`, async ({ browser }) => {
    const { p, erros } = await abrir(browser, t);
    for (const modo of ["fuga", "patrulha"]) {
      await p.evaluate((m) => (window as any).fuga.jogarSolo(m, "facil"), modo);
      await largar(p);
      const l = await caixas(p, t.celular ? ".bt-toque, .trilho-volante, .estado, .p-celular .mapa, .p-celular .cerco" : ".p-pc .vaga, .p-pc .quadro, .p-pc .mapa, .p-pc .extra, .p-pc .cerco");
      expect(l.length).toBeGreaterThan(4);
      expect(sobrepostas(l.filter((c) => !c.redondo)), modo).toEqual([]);
      expect(encostados(l.filter((c) => c.redondo), 0), modo).toEqual([]);
      for (const c of l) expect(c.x >= -0.5 && c.y >= -0.5 && c.x + c.w <= t.w + 0.5 && c.y + c.h <= t.h + 0.5, `${c.nome} dentro da tela`).toBe(true);
      if (t.celular) {
        const b = await caixas(p, ".bt-toque");
        for (const c of b) expect(Math.min(c.w, c.h), `tamanho de ${c.nome}`).toBeGreaterThanOrEqual(55.5);
        expect(encostados(b, 10), `10 px entre botões (${modo})`).toEqual([]);
        for (const c of b) expect(sobrepostas([c, ...l.filter((o) => !o.redondo)]), `${c.nome} × painel`).toEqual([]);
        // o centro da pista fica livre
        for (const c of b) expect(c.x + c.w < t.w * 0.36 || c.x > t.w * 0.6 || c.y + c.h < t.h * 0.2, `${c.nome} fora do centro`).toBe(true);
      }
    }
    expect(erros).toEqual([]);
  });
  test(`${nome}: menus cabem na tela e nenhum botão cobre outro`, async ({ browser }) => {
    const { p, erros } = await abrir(browser, t);
    const telas: [string, string][] = [["menu", "irMenu()"], ["lado", "irLado()"], ["garagem", "irGaragem()"], ["funções", "irFuncoes(()=>{})"], ["ranking", "irRanking()"], ["online", "irOnline()"], ["ajustes", "irConfig(()=>{})"]];
    for (const [n, f] of telas) {
      await p.evaluate((x) => (0, eval)(`fuga.${x}`), f);
      await p.waitForTimeout(250);
      const l = await caixas(p, ".tela button, .tela input");
      expect(l.length, n).toBeGreaterThan(0);
      expect(sobrepostas(l.filter((c) => c.nome !== "")), n).toEqual([]);
      for (const c of l) expect(c.x >= -0.5 && c.x + c.w <= t.w + 0.5, `${n}: ${c.nome} na largura`).toBe(true);
      // o que passa da altura precisa estar numa área que rola
      const presos = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>(".tela button, .tela input")].filter((e) => {
        const r = e.getBoundingClientRect();
        if (!r.height || (r.top >= -1 && r.bottom <= innerHeight + 1)) return false;
        for (let q = e.parentElement; q; q = q.parentElement) if (/auto|scroll/.test(getComputedStyle(q).overflowY) && q.scrollHeight > q.clientHeight) return false;
        return true;
      }).map((e) => e.innerText || e.className));
      expect(presos, n).toEqual([]);
    }
    expect(erros).toEqual([]);
  });
}
for (const t of [TAMANHOS[0]!, TAMANHOS[2]!])
  test(`${t.w}x${t.h}: o carro ocupa de 15% a 19% da largura`, async ({ browser }) => {
    const { p } = await abrir(browser, { ...t, desenha: true });
    await p.evaluate(() => (window as any).fuga.jogarSolo("fuga", "facil"));
    await largar(p);
    const larg = await p.evaluate(() => (window as any).fuga.cena.carroTela.larg as number);
    expect(larg).toBeGreaterThan(0.15);
    expect(larg).toBeLessThan(0.19);
  });
for (const escala of [0.8, 1.4]) {
  test(`interface em ${escala * 100}% no computador continua sem sobreposição`, async ({ browser }) => {
    const { p } = await abrir(browser, { w: 1366, h: 768, prefs: { escala } });
    await p.evaluate(() => (window as any).fuga.jogarSolo("patrulha", "facil"));
    await largar(p);
    expect(sobrepostas(await caixas(p, ".p-pc .vaga, .p-pc .quadro, .p-pc .mapa, .p-pc .extra, .p-pc .cerco"))).toEqual([]);
  });
  test(`interface em ${escala * 100}% no celular continua sem sobreposição`, async ({ browser }) => {
    const { p } = await abrir(browser, { w: 800, h: 360, celular: true, prefs: { escala } });
    await p.evaluate(() => (window as any).fuga.jogarSolo("patrulha", "facil"));
    await largar(p);
    const l = await caixas(p, ".bt-toque, .trilho-volante, .estado, .p-celular .mapa, .p-celular .cerco");
    const b = l.filter((c) => c.redondo);
    expect(encostados(b, 10)).toEqual([]);
    for (const c of b) expect(Math.min(c.w, c.h)).toBeGreaterThanOrEqual(55.5);
    expect(sobrepostas(l.filter((c) => !c.redondo))).toEqual([]);
    for (const c of b) expect(sobrepostas([c, ...l.filter((o) => !o.redondo)])).toEqual([]);
  });
}
test("celular em pé pede para virar o aparelho", async ({ browser }) => {
  const { p } = await abrir(browser, { w: 360, h: 800, celular: true });
  await expect(p.locator(".camada.girar")).toBeVisible();
  await p.setViewportSize({ width: 800, height: 360 });
  await expect(p.locator(".camada.girar")).toBeHidden();
});
for (const canhoto of [false, true])
  test(`recorte da câmera${canhoto ? " (canhoto)" : ""}: nenhum botão fica embaixo dele`, async ({ browser }) => {
    const { p, cx } = await abrir(browser, { w: 844, h: 390, celular: true, prefs: { canhoto } });
    // medidas de um celular com recorte, deitado: 47 px de cada lado e 21 px embaixo
    await (await cx.newCDPSession(p)).send("Emulation.setSafeAreaInsetsOverride" as never, { insets: { top: 0, left: 47, right: 47, bottom: 21 } } as never);
    for (const modo of ["fuga", "patrulha"]) {
      await p.evaluate((m) => (window as any).fuga.jogarSolo(m, "facil"), modo);
      await largar(p);
      const l = await caixas(p, ".bt-toque, .trilho-volante, .estado, .p-celular .mapa");
      for (const c of l) expect(c.x >= 47 && c.x + c.w <= 844 - 47 && c.y + c.h <= 390 - 21, `${modo}: ${c.nome}`).toBe(true);
      expect(encostados(l.filter((c) => c.redondo), 10)).toEqual([]);
    }
    await p.evaluate(() => (window as any).fuga.irMenu());
    for (const c of await caixas(p, ".tela button")) expect(c.x >= 47 && c.x + c.w <= 844 - 47, `menu: ${c.nome}`).toBe(true);
  });
for (const celular of [false, true])
  test(`setas de perigo no ${celular ? "celular" : "computador"}: três viaturas juntas, as três distâncias legíveis`, async ({ browser }) => {
    for (const prefs of [{}, { daltonico: true }, { escala: 1.4 }]) {
      const { p, cx } = await abrir(browser, celular ? { w: 667, h: 375, celular, prefs } : { w: 1366, h: 768, prefs });
      await p.evaluate(() => (window as any).fuga.jogarSolo("fuga", "facil"));
      await largar(p);
      await p.evaluate(() => { const q = (window as any).fuga.partida; setInterval(() => { q.mundo.veiculos.filter((v: any) => !v.fug).forEach((v: any, i: number) => { v.s = v.as = q.eu.s - 111 - i * 9; v.x = v.ax = q.eu.x; }); }, 8); });
      await p.waitForTimeout(900);
      const l = (await caixas(p, ".seta")).filter((c) => /\d/.test(c.nome));
      expect(l.length, JSON.stringify(prefs)).toBe(3);
      expect(sobrepostas(l), JSON.stringify(prefs)).toEqual([]);
      await cx.close();
    }
  });
