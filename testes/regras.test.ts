import { describe, expect, it } from "vitest";
import { B, Bancada, funcao } from "./apoio/bancada.ts";
import { FUNCOES, ITENS } from "../pacotes/regras/src/index.ts";

describe("física da tabela 6", () => {
  it("fugitivo chega perto de 223 km/h e nunca passa", () => {
    const b = new Bancada({ v: 20 });
    let maior = 0;
    b.anda(20, () => { maior = Math.max(maior, b.f.v); });
    expect(maior).toBeGreaterThan(60);
    expect(maior).toBeLessThanOrEqual(62.01);
  });
  it("nitro leva a até 76 m/s e acaba em cerca de 3 s", () => {
    const b = new Bancada({ v: 60 });
    b.f.nitro = 100;
    b.cf.nitro = true;
    let maior = 0, ligado = 0;
    b.anda(6, () => { maior = Math.max(maior, b.f.v); if (b.f.nitroLigado) ligado += 1 / 60; });
    expect(maior).toBeGreaterThan(70);
    expect(maior).toBeLessThanOrEqual(76.01);
    expect(ligado).toBeGreaterThan(2.7);
    expect(ligado).toBeLessThan(3.5);
  });
  it("viatura a mais de 350 m ganha no máximo 6%; o fugitivo nunca", () => {
    const b = new Bancada({ s: 4000, v: 62 });
    b.p.s = 3000;
    b.p.v = 60;
    let maior = 0, fug = 0;
    b.anda(15, () => { maior = Math.max(maior, b.p.v); fug = Math.max(fug, b.f.v); });
    expect(maior).toBeGreaterThan(64);
    expect(maior).toBeLessThanOrEqual(64 * 1.06 + 0.01);
    expect(fug).toBeLessThanOrEqual(62.01);
  });
  it("acostamento é mais lento", () => {
    const b = new Bancada({ v: 60 });
    b.anda(12, () => { b.f.x = 8.6; b.f.vx = 0; });
    expect(b.f.v).toBeLessThan(62 * 0.8 + 0.5);
  });
  it("viatura destruída volta 4 s depois, 120 m atrás", () => {
    const b = new Bancada();
    b.cola(40, 3.5);
    b.m.danificar(b.p, 999, b.f.id);
    expect(b.teve("destruido") || b.m.eventos.some((e) => e.t === "destruido")).toBe(true);
    b.anda(3.8);
    expect(b.p.vivo).toBe(false);
    b.anda(0.3);
    expect(b.p.vivo).toBe(true);
    expect(b.f.s - b.p.s).toBeGreaterThan(105);
    expect(b.f.s - b.p.s).toBeLessThan(135);
  });
});

describe("os 18 obstáculos da tabela 7", () => {
  const casos: [string, () => void][] = [
    ["1 lama", () => {
      const b = new Bancada({ v: 60 });
      for (let i = 0; i < 6; i++) b.por("lama", 15 + i * 4.5);
      let menor = 99;
      b.anda(1.2, () => { menor = Math.min(menor, b.f.v); });
      expect(menor).toBeLessThan(45);
      expect(b.f.sujeira).toBeGreaterThan(0.2);
      expect(b.f.tLama).toBeGreaterThan(0);
      const c = new Bancada({ v: 60 });
      c.f.tTodoTerreno = 10;
      c.por("lama", 15);
      c.anda(0.6);
      expect(c.f.tLama).toBe(0);
    }],
    ["2 poça", () => {
      const b = new Bancada({ v: 55 });
      b.por("poca", 12);
      b.anda(0.3);
      expect(b.f.tAqua).toBeGreaterThan(0.3);
      const c = new Bancada({ v: 30 });
      c.cf.acel = 0;
      c.por("poca", 12);
      c.anda(0.6);
      expect(c.f.tAqua).toBe(0);
    }],
    ["3 óleo", () => {
      const b = new Bancada();
      b.por("oleo", 12);
      b.cf.volante = 0.3;
      b.anda(0.3);
      expect(b.f.tOleo).toBeGreaterThan(0.5);
      const c = new Bancada();
      c.por("oleo", 12);
      c.anda(0.5);
      expect(c.f.tOleo).toBe(0);
    }],
    ["4 buraco", () => {
      const b = new Bancada();
      b.por("buraco", 12);
      b.anda(0.4);
      expect(b.f.resist).toBe(92);
      expect(b.teve("buraco")).toBe(true);
    }],
    ["5 areia", () => {
      const b = new Bancada({ v: 60 });
      b.por("areia", 8);
      b.anda(0.15);
      expect(b.f.superficie).toBe(4);
      expect(B.obstaculos.areia.aderencia).toBe(0.6);
    }],
    ["6 cone", () => {
      const b = new Bancada();
      const id = b.por("cone", 12);
      b.anda(0.4);
      expect(b.f.resist).toBe(98);
      expect(b.m.removidos.has(id)).toBe(true);
    }],
    ["7 barreira", () => {
      const b = new Bancada();
      b.por("barreira", 12);
      b.anda(0.3);
      expect(b.f.resist).toBe(65);
      expect(b.f.v).toBeLessThan(14);
    }],
    ["8 cavalete", () => {
      const b = new Bancada();
      const id = b.por("cavalete", 12);
      b.anda(0.4);
      expect(b.f.resist).toBe(88);
      expect(b.m.removidos.has(id)).toBe(true);
    }],
    ["9 tronco (e a blindagem protege)", () => {
      const b = new Bancada();
      b.por("tronco", 12);
      b.anda(0.4);
      expect(b.f.resist).toBe(75);
      const c = new Bancada();
      c.item("blindagem");
      c.por("tronco", 12);
      c.anda(0.4);
      expect(c.f.resist).toBe(100);
      expect(c.teve("escudo")).toBe(true);
      expect(c.f.tBlind).toBe(0);
    }],
    ["10 pedra", () => {
      const b = new Bancada();
      b.por("pedra", 12);
      b.anda(0.4);
      expect(b.f.resist).toBe(80);
      // pedra que rola: primeiro avisa, só depois machuca
      const c = new Bancada();
      c.por("pedra", 170, c.f.x, 1);
      c.anda(1);
      expect(c.teve("pedraCaindo")).toBe(true);
    }],
    ["11 galhos", () => {
      const b = new Bancada();
      b.por("galhos", 6);
      b.anda(0.1);
      expect(b.f.superficie).toBe(5);
      expect(b.f.resist).toBe(100);
    }],
    ["12 quebra-molas", () => {
      const b = new Bancada();
      b.por("quebraMolas", 12, 0);
      let alto = 0;
      b.anda(0.8, () => { alto = Math.max(alto, b.f.y); });
      expect(alto).toBeGreaterThan(0.2);
      const c = new Bancada({ v: 25 });
      c.cf.acel = 0;
      c.por("quebraMolas", 12, 0);
      c.anda(1, () => { expect(c.f.y).toBe(0); });
    }],
    ["13 trânsito, com dano de 15 a 30", () => {
      const D = B.batida.transito;
      expect([D.moto, D.leve, D.medio, D.pesado]).toEqual([15, 18, 22, 30]);
      const b = new Bancada({ v: 60 });
      b.carro("seda", 18, 1, 22);
      b.anda(1);
      expect(b.f.resist).toBeLessThan(100);
      expect(b.teve("transito")).toBe(true);
    }],
    ["14 caixa do caminhão", () => {
      const b = new Bancada();
      b.por("caixa", 12);
      b.anda(0.4);
      expect(b.f.resist).toBe(90);
      const c = new Bancada();
      c.carro("carga", 120, 2, 24);
      c.anda(6);
      expect(c.teve("caixaCaiu")).toBe(true);
    }],
    ["15 obra: a seta luminosa também para o carro", () => {
      const b = new Bancada();
      b.por("setaObra", 12);
      b.anda(0.3);
      expect(b.f.resist).toBe(65);
    }],
    ["16 fio com faísca", () => {
      const b = new Bancada();
      b.f.nitro = 100;
      b.cf.nitro = true;
      b.por("fio", 12);
      b.anda(0.4);
      expect(b.f.tFio).toBeGreaterThan(1);
      expect(b.f.nitroLigado).toBe(0);
    }],
    ["17 neblina: esconde do helicóptero", () => {
      const b = new Bancada();
      b.m.pista.zonas.push({ tipo: "neblina", s0: 900, s1: 1600, dado: 1 } as never);
      b.m.heli = 10;
      b.anda(0.2);
      expect(b.m.heliEscondido).toBe(1);
      expect(b.m.marcado()).toBe(false);
    }],
    ["18 vento na ponte", () => {
      const b = new Bancada();
      b.m.pista.zonas.push({ tipo: "ponte", s0: 900, s1: 2600, dado: 1 } as never, { tipo: "vento", s0: 900, s1: 2600, dado: 1 } as never);
      const x0 = b.f.x;
      b.anda(1.5);
      expect(Math.abs(b.f.x - x0)).toBeGreaterThan(0.5);
    }],
  ];
  it.each(casos)("%s", (_n, f) => f());
  it("são 18", () => expect(casos.length).toBe(18));
});

describe("as 12 ajudas da tabela 8", () => {
  const casos: [string, () => void][] = [
    ["nitro", () => {
      const b = new Bancada();
      b.f.nitro = 10;
      expect(b.m.darItem(b.f, 1)).toBe(true);
      expect(b.f.nitro).toBeGreaterThan(30);
      expect(b.f.item0).toBe(0); // vai para a barra própria, não ocupa espaço
    }],
    ["blindagem", () => {
      const b = new Bancada();
      b.item("blindagem");
      expect(b.f.tBlind).toBeGreaterThan(5.8);
      b.anda(6.1);
      expect(b.f.tBlind).toBe(0);
    }],
    ["reparo", () => {
      const b = new Bancada();
      b.f.resist = 40;
      b.item("reparo");
      expect(b.f.resist).toBe(75);
    }],
    ["fumaca", () => {
      const b = new Bancada();
      b.item("fumaca");
      b.cola(20, 0);
      expect(b.m.naFumaca(b.p)).toBe(true);
      b.anda(4.1);
      expect(b.m.naFumaca(b.p)).toBe(false);
    }],
    ["oleo", () => {
      const b = new Bancada();
      b.item("oleo");
      expect(b.m.dinamicos.some((d) => d.tipo === "oleo" && Math.abs(d.vida - 8) < 0.2)).toBe(true);
      b.cola(45, 0);
      b.cp.volante = 0.2;
      b.anda(1.2, () => { b.p.x = b.f.x; });
      expect(b.teve("oleo")).toBe(true);
    }],
    ["pulso", () => {
      const b = new Bancada();
      b.cola(25, 0);
      b.p.tTurbo = 2;
      b.item("pulso");
      expect(b.p.tSemPoder).toBeGreaterThan(2.3);
      expect(b.p.tTurbo).toBe(0);
      const c = new Bancada();
      c.cola(45, 0);
      c.item("pulso");
      expect(c.p.tSemPoder).toBe(0);
    }],
    ["ima", () => {
      const b = new Bancada();
      b.item("ima");
      b.m.pista.fichas.push({ id: 1, s: b.f.s + 20, x: b.f.x + 6 });
      b.anda(0.6);
      expect(b.f.fichas).toBe(1);
      const c = new Bancada();
      c.m.pista.fichas.push({ id: 1, s: c.f.s + 20, x: c.f.x + 6 });
      c.anda(0.6);
      expect(c.f.fichas).toBe(0);
    }],
    ["todoTerreno", () => {
      const b = new Bancada();
      b.item("todoTerreno");
      b.por("lama", 12);
      b.por("poca", 22);
      b.anda(0.7);
      expect(b.f.tLama + b.f.tAqua).toBe(0);
    }],
    ["bloqueador", () => {
      const b = new Bancada();
      b.m.heli = 10;
      b.anda(0.1);
      expect(b.m.marcado()).toBe(true);
      b.item("bloqueador");
      expect(b.m.marcado()).toBe(false);
    }],
    ["isca", () => {
      const b = new Bancada();
      b.item("isca");
      expect(b.f.tIsca).toBeGreaterThan(5.8);
    }],
    ["reforcado", () => {
      const b = new Bancada();
      b.item("reforcado");
      b.m.criarDinamico("pregos", b.f.s + 20, b.f.x, 10, 0, b.p.id);
      b.anda(0.6);
      expect(b.f.tPregos).toBe(0);
      expect(b.f.reforcado).toBe(0);
    }],
    ["reflexo", () => {
      const b = new Bancada();
      b.item("reflexo");
      expect(b.f.tReflexo).toBeGreaterThan(1.8);
      expect(b.f.tReflexo).toBeLessThan(2.1);
      const c = new Bancada({ online: true });
      c.item("reflexo");
      expect(c.f.tReflexo).toBeGreaterThan(4.8);
    }],
  ];
  it.each(casos)("%s", (_n, f) => f());
  it("são as 12 da lista", () => expect(casos.map((c) => c[0])).toEqual(ITENS.slice(1)));
  it("guarda no máximo três", () => {
    const b = new Bancada();
    expect([2, 3, 4, 5].map((i) => b.m.darItem(b.f, i))).toEqual([true, true, true, false]);
  });
});

describe("as 12 funções da polícia da tabela 9", () => {
  const com = (n: (typeof FUNCOES)[number], ds = 30, dx = 0): Bancada => {
    const b = new Bancada({ funcoes: [funcao(n), 1, 2, 3], s: 1500 });
    b.cola(ds, dx);
    return b;
  };
  const gastou = (b: Bancada, n: (typeof FUNCOES)[number]): void => {
    expect(b.p.energia).toBeLessThan(100 - B.funcoes[n].energia + B.energia.porAcerto + 1);
    expect(b.p.rec0).toBeGreaterThan(B.funcoes[n].recarga - 0.2);
  };
  const casos: [(typeof FUNCOES)[number], () => void][] = [
    ["turbo", () => {
      const b = com("turbo", 100);
      b.p.v = 60;
      b.usarP(0);
      gastou(b, "turbo");
      let maior = 0;
      b.anda(2.4, () => { maior = Math.max(maior, b.p.v); });
      expect(maior).toBeGreaterThan(69);
      expect(maior).toBeLessThanOrEqual(75.01);
    }],
    ["toque", () => {
      const b = com("toque", 3.5, 2.05);
      b.usarP(0);
      expect(b.f.tRodopio).toBe(0); // tem aviso antes
      b.anda(1.2, () => { if (b.p.tToque > 0) b.cola(3.5, 2.05); });
      expect(b.teve("rodopio")).toBe(true);
      const c = com("toque", 3.5, 2.05);
      c.usarP(0);
      c.anda(1.2, () => { if (c.p.tToque > 0) c.cola(3.5, 5.5); });
      expect(c.teve("rodopio")).toBe(false);
    }],
    ["pregos", () => {
      const b = com("pregos");
      b.usarP(0);
      const d = b.m.dinamicos.find((q) => q.tipo === "pregos")!;
      expect(d.s - b.f.s).toBeGreaterThan(190);
      b.anda(6, () => { b.f.x = d.x; });
      expect(b.teve("pregos")).toBe(true);
    }],
    ["bloqueio", () => {
      const b = com("bloqueio");
      b.usarP(0);
      const d = b.m.dinamicos.filter((q) => q.tipo === "bloqueio");
      expect(d.length).toBe(2);
      expect(d[0]!.s - b.f.s).toBeGreaterThan(260);
      b.p.rec0 = 0;
      b.p.energia = 100;
      b.eventos.length = 0;
      b.usarP(0);
      expect(b.teve("negado")).toBe(true); // dois bloqueios não ficam a menos de 400 m
      b.anda(7, () => { b.f.x = d[0]!.x; });
      expect(b.f.resist).toBeLessThan(100);
    }],
    ["helicoptero", () => {
      const b = com("helicoptero");
      b.usarP(0);
      expect(b.m.marcado()).toBe(true);
      b.anda(10.2);
      expect(b.m.heli).toBe(0);
    }],
    ["drone", () => {
      const b = com("drone");
      b.m.pista.itens.push({ id: 5, s: b.f.s + 260, x: 0, tipo: 3 });
      b.usarP(0);
      b.anda(1.3);
      expect(b.m.itensPegos.has(5)).toBe(true);
    }],
    ["pulso", () => {
      const b = com("pulso");
      b.f.nitro = 100;
      b.cf.nitro = true;
      b.usarP(0);
      b.anda(1);
      expect(b.f.tSemNitro).toBe(0);
      b.anda(0.3);
      expect(b.f.tSemNitro).toBeGreaterThan(2.5);
      expect(b.f.nitroLigado).toBe(0);
      const c = com("pulso");
      c.usarP(0);
      c.cf.volante = 1;
      c.anda(1.3);
      expect(c.f.tSemNitro).toBe(0); // mudou de faixa: escapou
    }],
    ["gancho", () => {
      const b = com("gancho", 8);
      b.usarP(0);
      b.anda(1.2, () => { if (b.p.tGanchoAviso > 0) b.cola(8, 0); });
      expect(b.p.tGancho).toBeGreaterThan(0);
      let n = 0;
      b.anda(2, () => { b.cf.volante = Math.floor(n++ / 18) % 2 ? 1 : -1; });
      expect(b.p.tGancho).toBe(0);
    }],
    ["reforco", () => {
      const b = com("reforco");
      b.usarP(0);
      expect(b.m.veiculos.some((v) => v.reforco)).toBe(true);
      b.anda(20);
      expect(b.m.veiculos.some((v) => v.reforco)).toBe(false);
    }],
    ["barreiraMovel", () => {
      const b = com("barreiraMovel");
      b.usarP(0);
      b.anda(0.5);
      expect(b.m.dinamicos.filter((d) => d.tipo === "cavalete").length).toBe(3);
    }],
    ["semaforo", () => {
      const b = com("semaforo");
      b.usarP(0);
      b.anda(4);
      const livre = b.m.corredor.livre;
      const naFrente = b.m.carros.filter((c) => c.s > b.f.s + 20 && c.s < b.f.s + 260);
      expect(naFrente.length).toBeGreaterThan(0);
      expect(naFrente.every((c) => c.faixa < livre || c.faixa > livre + 1)).toBe(true);
    }],
    ["blindagem", () => {
      const b = com("blindagem");
      b.usarP(0);
      b.item("pulso");
      expect(b.p.tSemPoder).toBe(0);
    }],
  ];
  it.each(casos)("%s", (_n, f) => f());
  it("são as 12 da lista", () => expect(casos.map((c) => c[0]).sort()).toEqual([...FUNCOES].sort()));
  it("sem energia ou em recarga não funciona", () => {
    const b = com("helicoptero");
    b.p.energia = 10;
    b.usarP(0);
    expect(b.m.heli).toBe(0);
    b.p.energia = 100;
    b.p.rec0 = 3;
    b.usarP(0);
    expect(b.m.heli).toBe(0);
  });
  it("energia: 5 por segundo com três policiais, até 100", () => {
    expect(B.energia.porSegundo).toBe(5);
    const b = com("turbo", 300);
    b.p.energia = 0;
    b.anda(100);
    expect(b.p.energia).toBeLessThanOrEqual(100);
  });
  it("perder o controle não se soma: há 3 s de proteção", () => {
    const b = com("toque");
    expect(b.m.rodopiar(b.f, 0.9, 1)).toBe(true);
    b.anda(1);
    expect(b.m.rodopiar(b.f, 0.9, 1)).toBe(false);
    b.anda(3);
    expect(b.m.rodopiar(b.f, 0.9, 1)).toBe(true);
  });
});

describe("fim da partida", () => {
  it("o cerco fecha com viaturas coladas e cai quando elas se afastam", () => {
    const b = new Bancada();
    b.anda(17);
    b.anda(2, () => b.cola(6.5, 1));
    const c = b.m.cerco;
    expect(c).toBeGreaterThan(25);
    b.cola(100, 0);
    b.anda(1);
    expect(b.m.cerco).toBeLessThan(c);
    b.anda(12, () => { if (!b.m.fim) b.cola(6.5, 1); });
    expect(b.m.fim?.vencedor).toBe("policia");
    expect(b.m.fim?.motivo).toBe("cerco");
  });
  it("cruzar a divisa dá vitória ao fugitivo", () => {
    const b = new Bancada();
    b.f.s = b.m.pista.comprimento - 60;
    b.anda(2);
    expect(b.m.fim).toMatchObject({ vencedor: "fugitivo", motivo: "divisa" });
  });
  it("resistência zerada dá vitória à polícia", () => {
    const b = new Bancada();
    b.m.danificar(b.f, 500);
    expect(b.m.fim).toMatchObject({ vencedor: "policia", motivo: "destruido" });
  });
  it("quase parado com viatura perto perde", () => {
    const b = new Bancada({ v: 2 });
    b.cf.acel = 0;
    b.anda(4, () => { if (!b.m.fim) { b.f.v = 1; b.cola(10, 0); b.p.v = 1; } });
    expect(b.m.fim?.motivo).toBe("parado");
  });
});
