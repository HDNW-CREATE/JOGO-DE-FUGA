import { B, Mundo, comandoVazio } from "@fuga/regras";
import tam from "virtual:tamanhos";
import { Cena } from "./render/cena.ts";
import { Carregador } from "./render/gl.ts";
import cfg from "../../../configuracao.json";
import "@fontsource/barlow-condensed/700.css";

const w = window as unknown as Record<string, unknown>;
const cel = innerHeight < 500;
const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const cena = new Cena();
w["cena"] = cena;
w["B"] = B;
let t0 = 0;
await document.fonts.load('700 40px "Barlow Condensed"');
await cena.abrir(document.getElementById("c") as HTMLCanvasElement, {
  celular: cel, distancia: cfg.camera.CAMERA_DISTANCIA[cel ? "celular" : "pc"], altura: cfg.camera.CAMERA_ALTURA[cel ? "celular" : "pc"], opcaoCamera: 1, tremor: true, menosMovimento: false, sireneFixa: false,
  cores: Object.values(cfg.coresDoCarro).map(hex), resolucao: 2,
}, new Carregador("/", tam));
cena.medir(innerWidth, innerHeight);
/** monta uma cena parada: posição, lado, o que fazer */
w["cenario"] = (o: { s: number; lado?: "fugitivo" | "policia"; passos?: number; semente?: number; viaturas?: number; x?: number; v?: number; volante?: number; nitro?: boolean; tempo?: number; tras?: boolean; mexe?: (m: Mundo) => void }) => {
  const m = new Mundo({ semente: o.semente ?? 4242, modo: "fuga", nivel: "normal" });
  const f = m.criarVeiculo("fugitivo", o.lado === "policia");
  const ps = [];
  for (let i = 0; i < (o.viaturas ?? 3); i++) ps.push(m.criarVeiculo("policia", !(o.lado === "policia" && i === 0)));
  f.s = f.as = o.s; f.x = f.ax = o.x ?? 1.75; f.v = o.v ?? 55;
  ps.forEach((p, i) => { p.s = p.as = o.s - 14 - i * 11; p.x = p.ax = [-1.75, 5.25, 1.75][i % 3]!; p.v = o.v ?? 55; });
  const eu = o.lado === "policia" ? ps[0]! : f;
  if (o.lado === "policia") { eu.s = eu.as = o.s - 16; }
  // enche o trânsito
  while (m.proxTransito < m.pista.transito.length && m.pista.transito[m.proxTransito]!.s < o.s - 60) m.proxTransito++;
  o.mexe?.(m);
  cena.novaPista(m.pista);
  cena.recomecar();
  let tempo = o.tempo ?? 3;
  for (let i = 0; i < (o.passos ?? 30); i++) {
    const c = comandoVazio();
    c.volante = o.volante ?? 0; c.nitro = !!o.nitro;
    m.passo(new Map([[eu.id, c]]));
    for (const e of m.eventos) cena.evento(e, eu.id, m);
    m.eventos.length = 0;
    tempo += 1 / 60;
    if (i > (o.passos ?? 30) - 40) cena.desenhar({ mundo: m, eu, alfa: 1, dt: 1 / 60, tempo, olharTras: !!o.tras, mira: [], desvioS: 0, desvioX: 0, guiaX: -99 });
  }
  w["m"] = m;
  return { carro: cena.carroTela, s: eu.s, trecho: m.pista.trecho(eu.s) };
};
w["ms"] = () => performance.now() - t0;
w["pronto"] = true;
