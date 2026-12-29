import { spawn, type ChildProcess } from "node:child_process";
import { ColyseusSDK } from "@colyseus/sdk";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { B, Bancada, funcao } from "./apoio/bancada.ts";
import { desempacotar, empacotar, fotografar, aplicarVeiculo, limparApelido, Veiculo, FUNCOES, type Evento, type Instantaneo, type MsgInicio, type MsgResultado } from "../pacotes/regras/src/index.ts";

const PORTA = 3790;
const espera = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

describe("pacotes de rede", () => {
  it("comando vai e volta igual", () => {
    const c = { seq: 7, volante: -0.35, acel: 1, freio: 0.2, mao: true, nitro: true, usar: 2, sirene: false, holofote: true };
    expect(desempacotar(empacotar(c))).toEqual(c);
  });
  it("lixo é recusado e exagero é cortado", () => {
    for (const x of [null, 5, "a", {}, [1, 2], [1, 2, 3, 4, 5, "6"], [1, NaN, 0, 0, 0, 0], [1, Infinity, 0, 0, 0, 0]]) expect(desempacotar(x)).toBeNull();
    expect(desempacotar([1, 99999, 99999, -500, 255, 99])).toMatchObject({ volante: 1, acel: 1, freio: 0, usar: 3 });
  });
  it("a fotografia guarda posição, velocidade e efeitos", () => {
    const b = new Bancada();
    b.item("blindagem");
    b.anda(1);
    const f = JSON.parse(JSON.stringify(fotografar(b.m, [], { rm: [], it: [], fi: [] }, []))) as Instantaneo;
    const v = new Veiculo();
    aplicarVeiculo(v, f.ve[0]!);
    expect(v.s).toBeCloseTo(b.f.s, 2);
    expect(v.v).toBeCloseTo(b.f.v, 2);
    expect(v.tBlind).toBeCloseTo(b.f.tBlind, 1);
  });
  it("apelido: até 14 letras, sem palavrão nem código de página", () => {
    expect(limparApelido("  João   Silva ")).toBe("João Silva");
    expect([...limparApelido("abcdefghijklmnopqrstu")].length).toBe(14);
    expect(limparApelido("<b>oi</b>")).not.toContain("<");
    expect(limparApelido("p0rr4")).toBe("Motorista");
    expect(limparApelido(123)).toBe("Motorista");
  });
});

describe("servidor de verdade", () => {
  let filho: ChildProcess;
  const site = `http://127.0.0.1:${PORTA}`, ajuda = `http://127.0.0.1:${PORTA + 1000}`;
  beforeAll(async () => {
    filho = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "--import", "tsx", "testes/apoio/servidor.ts"], { env: { ...process.env, PORT: String(PORTA), BANCO: ":memory:" }, stdio: "ignore" });
    for (let i = 0; i < 100; i++) {
      if (await fetch(`${site}/api/saude`).then((r) => r.ok, () => false)) return;
      await espera(100);
    }
    throw new Error("o servidor não abriu");
  }, 15000);
  afterAll(() => void filho.kill());

  const op = (apelido: string, lado: string, modo = "operacao", funcoes = [0, 1, 2, 3]) => ({ apelido, lado, modo, privada: true, cor: 0, funcoes, aparelho: "pc" });
  interface Gente { sala: Awaited<ReturnType<ColyseusSDK["create"]>>; foto: Instantaneo | null; inicio: MsgInicio | null; fim: MsgResultado | null; ev: Evento[]; seq: number }
  const ouvir = (sala: Gente["sala"]): Gente => {
    const g: Gente = { sala, foto: null, inicio: null, fim: null, ev: [], seq: 0 };
    sala.reconnection.enabled = false;
    sala.onMessage("f", (f: Instantaneo) => { g.foto = f; g.ev.push(...f.ev); });
    sala.onMessage("inicio", (m: MsgInicio) => { g.inicio = m; });
    sala.onMessage("resultado", (r: MsgResultado) => { g.fim = r; });
    sala.onMessage("*", () => undefined);
    return g;
  };
  const dupla = async (modo = "operacao"): Promise<[Gente, Gente]> => {
    const c = new ColyseusSDK(site);
    const a = ouvir(await c.create("corrida", op("Ana", "fugitivo", modo)));
    const b = ouvir(await c.joinById(a.sala.roomId, op("Beto", "policia", modo)));
    await espera(150);
    a.sala.send("pronto", true);
    b.sala.send("pronto", true);
    for (let i = 0; i < 80 && !(a.inicio && b.inicio && a.foto && a.foto.t > 0); i++) await espera(100);
    return [a, b];
  };
  const carro = (g: Gente, quem = g.inicio!.meuVeiculo): Veiculo => {
    const v = new Veiculo();
    const i = g.foto!.me.findIndex((m) => m[0] === quem);
    aplicarVeiculo(v, g.foto!.ve[i]!);
    return v;
  };

  it("cliente adulterado não ganha velocidade, energia nem itens", async () => {
    const [a, b] = await dupla();
    const t0 = a.foto!.t, s0 = carro(a).s;
    let vMaior = 0;
    for (let i = 0; i < 60; i++) {
      // 8 comandos por pacote (4 vezes mais que o normal), valores absurdos, itens que não tem
      const l: number[][] = [];
      for (let k = 0; k < 8; k++) l.push([++a.seq, 0, 9999, -9999, 2, i % 3]);
      a.sala.send("c", l);
      a.sala.send("c", [[1, 2], "x", null, [++a.seq, NaN, 0, 0, 0, 0]]);
      a.sala.send("estado", { v: 500, nitro: 100, item0: 2, resist: 9999 });
      b.sala.send("c", [[++b.seq, 0, 100, 0, 4, i % 4], [++b.seq, 0, 100, 0, 4, -1]]);
      await espera(50);
      if (a.foto) vMaior = Math.max(vMaior, carro(a).v);
    }
    const f = carro(a), seg = (a.foto!.t - t0) / 1000;
    expect(vMaior).toBeLessThanOrEqual(76.1);
    expect(f.s - s0).toBeLessThanOrEqual(76 * seg + 5);
    expect(f.item0 + f.item1 + f.item2).toBe(0);
    expect(f.resist).toBeLessThanOrEqual(100);
    // a polícia começou com pouca energia: apertar sem parar não dá poder extra
    const usos = a.ev.filter((e) => e.t === "func" && e.v === b.inicio!.meuVeiculo);
    const gasto = usos.reduce((n, e) => n + B.funcoes[FUNCOES[e.a]!].energia, 0);
    expect(gasto).toBeLessThanOrEqual(100 + seg * 15);
    expect(carro(b).energia).toBeLessThanOrEqual(100);
    void a.sala.leave();
    void b.sala.leave();
  }, 25000);

  it("quem cai volta para a mesma corrida; enquanto isso um robô dirige", async () => {
    const [a, b] = await dupla();
    const token = a.sala.reconnectionToken, id = a.inicio!.meuVeiculo;
    a.sala.connection.close();
    await espera(2500);
    const enquanto = b.foto!.me.find((m) => m[0] === id)!;
    expect(enquanto[2]).toBe(1);
    expect(carro(b, id).v).toBeGreaterThan(10);
    const volta = ouvir(await new ColyseusSDK(site).reconnect(token));
    for (let i = 0; i < 30 && !(volta.inicio && volta.foto); i++) await espera(100);
    expect(volta.inicio).toMatchObject({ meuVeiculo: id, recomeco: true });
    await espera(300);
    expect(b.foto!.me.find((m) => m[0] === id)![2]).toBe(0);
    void volta.sala.leave();
    void b.sala.leave();
  }, 25000);

  it("duelo: fim, ranking, troca de lados", async () => {
    const [a, b] = await dupla("duelo");
    await fetch(`${ajuda}/divisa?m=60&sala=${a.sala.roomId}`);
    for (let i = 0; i < 60 && !a.fim; i++) await espera(100);
    expect(a.fim).toMatchObject({ vencedor: "fugitivo", motivo: "divisa", ultima: false });
    const r = (await (await fetch(`${site}/api/ranking?lado=fugitivo`)).json()) as { lista: { apelido: string; pontos: number }[] };
    expect(r.lista.some((l) => l.apelido === "Ana" && l.pontos > 0)).toBe(true);
    const antes = a.inicio!.rodada;
    for (let i = 0; i < 100 && a.inicio!.rodada === antes; i++) await espera(100);
    expect(a.inicio!.rodada).toBe(2);
    await espera(400);
    expect(a.foto!.me.find((m) => m[0] === a.inicio!.meuVeiculo)![1]).toBe(0); // Ana agora é polícia
    expect(b.foto!.me.find((m) => m[0] === b.inicio!.meuVeiculo)![1]).toBe(1);
    void a.sala.leave();
    void b.sala.leave();
  }, 30000);

  it("ninguém grava no ranking pela internet, e pacote enorme derruba a conexão", async () => {
    expect((await fetch(`${site}/api/ranking`, { method: "POST", body: "{}" })).ok).toBe(false);
    const g = ouvir(await new ColyseusSDK(site).create("corrida", op("Zé", "tanto")));
    let caiu = false;
    g.sala.onLeave(() => { caiu = true; });
    g.sala.onDrop?.(() => { caiu = true; });
    g.sala.send("c", "x".repeat(20000));
    await espera(700);
    expect(caiu).toBe(true);
  });
  it("código de sala errado dá erro", async () => {
    await expect(new ColyseusSDK(site).joinById("ZZZZZ", op("Zé", "tanto"))).rejects.toThrow();
  });
});
void funcao;
