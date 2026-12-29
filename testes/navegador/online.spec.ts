import { expect, test, type Browser, type Page } from "@playwright/test";
import { abrir } from "../apoio/navegador.ts";
import { redeRuim } from "../apoio/rede-ruim.ts";

// cada prova fecha as próprias janelas; senão elas continuam rodando e pesando nas seguintes
test.afterEach(async ({ browser }) => { for (const c of browser.contexts()) await c.close(); });

const ajuda = "http://127.0.0.1:4800";
/** o carro segue a trilha livre da pista sozinho, passando pelos mesmos comandos que uma pessoa usaria */
const piloto = (): void => {
  const f = (window as any).fuga, ler = f.entrada.ler.bind(f.entrada);
  f.entrada.ler = (c: any, dt: number, m: any, eu: any, cel: boolean) => {
    ler(c, dt, m, eu, cel);
    const g = m.pista.guia.find((q: any) => q.s > eu.s + eu.v * 0.8)?.x ?? 0;
    const alvo = eu.fug ? g : m.fugitivo?.x ?? 0;
    c.volante = Math.max(-1, Math.min(1, (alvo - eu.x) * 0.45 - eu.vx * 0.04));
    c.acel = 1;
  };
};
async function dupla(b: Browser, base = "", modo = ""): Promise<{ a: Page; c: Page; cod: string; erros: string[] }> {
  const A = await abrir(b, { w: 1280, h: 720, url: `${base}/?debug=1` });
  await A.p.getByRole("button", { name: "Jogar online" }).click();
  await A.p.fill("#apelido", "Ana");
  if (modo) await A.p.getByText(modo).first().click();
  await A.p.getByText("Criar sala privada").click();
  const cod = (await A.p.locator(".codigo-grande").textContent())!.trim();
  expect(cod).toMatch(/^[A-Z0-9]{5}$/);
  const C = await abrir(b, { w: 800, h: 360, celular: true, url: `${base}/?debug=1&sala=${cod}` });
  await C.p.fill("#apelido", "Beto");
  await C.p.locator(".cod-linha .bt").tap();
  await expect(A.p.locator(".vaga-sala:not(.livre)")).toHaveCount(2);
  await A.p.getByText("Estou pronto").click();
  await C.p.getByText("Estou pronto").tap();
  for (const p of [A.p, C.p]) {
    await p.waitForFunction(() => (window as any).fuga.partida, null, { timeout: 20000 });
    await p.evaluate(piloto);
  }
  await A.p.waitForFunction(() => (window as any).fuga.partida.mundo.tempo > 1, null, { timeout: 20000 });
  return { a: A.p, c: C.p, cod, erros: [...A.erros, ...C.erros] };
}
const ver = (p: Page) => p.evaluate(() => { const q = (window as any).fuga.partida; return { id: q.eu.id as number, lado: q.eu.lado as string, s: q.eu.s as number, v: q.eu.v as number, tempo: q.mundo.tempo as number, corr: q.correcoes as number, carros: Object.fromEntries(q.mundo.veiculos.map((v: any) => [v.id, v.s])) as Record<string, number>, nomes: [...q.nomes.values()] as string[] }; });

test("duas janelas, PC e celular, na mesma corrida; quem perde a internet volta", async ({ browser }) => {
  const rede = await redeRuim(3811, 3800, { atraso: 20, oscila: 5, perda: 0 });
  const { a, c, erros } = await dupla(browser, "http://127.0.0.1:3811");
  await a.waitForTimeout(2500);
  const [va, vc] = [await ver(a), await ver(c)];
  expect(va.lado).not.toBe(vc.lado);
  expect(va.nomes).toEqual(expect.arrayContaining(["Ana", "Beto"]));
  expect(vc.nomes).toEqual(expect.arrayContaining(["Ana", "Beto"]));
  // cada um vê o carro do outro no lugar certo (diferença só do instante da leitura)
  expect(Math.abs(va.carros[vc.id]! - vc.s)).toBeLessThan(45);
  expect(Math.abs(vc.carros[va.id]! - va.s)).toBeLessThan(45);
  expect(erros).toEqual([]);
  rede.cair();
  await expect(c.locator(".rede-caiu")).toBeVisible({ timeout: 5000 });
  await expect(c.locator(".rede-caiu")).toBeHidden({ timeout: 19000 });
  await c.waitForTimeout(1200);
  const depois = await ver(c);
  expect(depois.id).toBe(vc.id);
  expect(depois.s).toBeGreaterThan(vc.s);
  rede.fechar();
});
test("150 ms de atraso e 2% de perda: continua jogável até o fim", async ({ browser }) => {
  const rede = await redeRuim(3812, 3800, { atraso: 150, oscila: 20, perda: 0.02 });
  const { a, c, cod } = await dupla(browser, "http://127.0.0.1:3812");
  // mede de verdade: o próprio carro precisa andar liso e responder na hora
  const medir = (p: Page) => p.evaluate(async () => {
    const q = (window as any).fuga.partida;
    let t0 = performance.now(), s0 = q.eu.s + q.desvioS, saltos = 0, quadros = 0, pior = 0;
    const fim = t0 + 9000;
    while (performance.now() < fim && !q.fim) {
      await new Promise((r) => requestAnimationFrame(r));
      const t = performance.now(), s = q.eu.s + (q.desvioS ?? 0), dt = (t - t0) / 1000;
      if (dt > 0 && dt < 0.25) {
        const erro = Math.abs(s - s0 - q.eu.v * dt);
        pior = Math.max(pior, erro);
        if (erro > 3) saltos++;
        quadros++;
      }
      t0 = t;
      s0 = s;
    }
    return { saltos, quadros, pior: +pior.toFixed(2), ping: q.sala?.ping ?? (window as any).fuga.sala.ping, corr: q.correcoes };
  });
  const [ma, mc] = await Promise.all([medir(a), medir(c)]);
  console.log("150 ms + 2%:", JSON.stringify(ma), JSON.stringify(mc), `pacotes atrasados por perda: ${rede.perdidos()} de ${rede.total()}`);
  expect(rede.perdidos()).toBeGreaterThan(3);
  for (const m of [ma, mc]) {
    expect(m.ping).toBeGreaterThan(130);
    expect(m.quadros).toBeGreaterThan(60);
    expect(m.saltos / m.quadros).toBeLessThan(0.02);
  }
  await fetch(`${ajuda}/divisa?m=150&sala=${cod}`);
  for (const p of [a, c]) await expect(p.locator('html[data-tela="resultado"]')).toHaveCount(1, { timeout: 25000 });
  rede.fechar();
});
test("cliente mexido: mudar a velocidade no próprio navegador não muda nada no servidor", async ({ browser }) => {
  const { a, c, cod } = await dupla(browser);
  const quem = (await ver(a)).lado === "fugitivo" ? a : c;
  await quem.evaluate(() => {
    const q = (window as any).fuga.partida;
    setInterval(() => { q.eu.v = 200; q.eu.nitro = 100; q.eu.resist = 9999; q.eu.item0 = 2; q.eu.energia = 100; }, 5);
  });
  const id = (await ver(quem)).id;
  type R = { veiculos: { id: number; s: number; v: number }[] };
  const ler = async (): Promise<{ s: number; v: number }> => ((await (await fetch(`${ajuda}/?sala=${cod}`)).json()) as R).veiculos.find((v) => v.id === id)!;
  const p0 = await ler(), t0 = Date.now();
  let maior = 0;
  while (Date.now() - t0 < 4000) {
    maior = Math.max(maior, (await ler()).v);
    await quem.waitForTimeout(100);
  }
  const p1 = await ler();
  expect(maior).toBeLessThanOrEqual(76.1);
  expect(p1.s - p0.s).toBeLessThan(76.1 * ((Date.now() - t0) / 1000) + 8);
});
test("procura rápida: sem ninguém, os robôs completam em 12 segundos", async ({ browser }) => {
  const { p, erros } = await abrir(browser, { w: 1280, h: 720 });
  await p.getByRole("button", { name: "Jogar online" }).click();
  const t0 = Date.now();
  await p.getByText("Partida rápida").first().click();
  await p.waitForFunction(() => (window as any).fuga.partida, null, { timeout: 20000 });
  expect(Date.now() - t0).toBeLessThan(15500);
  expect((await ver(p)).nomes.length).toBe(4);
  expect(erros).toEqual([]);
});
