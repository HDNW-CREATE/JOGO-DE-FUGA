/**
 * Joga partidas inteiras entre robôs do mesmo nível e mostra quem venceu.
 * Uso: npx tsx testes/equilibrio.ts [partidas] [nivel|todos] [viaturas]
 * Para sortear outras pistas: SORTE=100 npx tsx testes/equilibrio.ts
 */
import { execFile } from "node:child_process";
import { cpus } from "node:os";
import { promisify } from "node:util";
import { Mundo, Sorteio, type Nivel } from "../pacotes/regras/src/index.ts";

export interface Resultado { fugitivo: number; total: number; motivos: Record<string, number>; tempo: number; distancia: number; pontosF: number; pontosP: number }

export function partida(semente: number, nivel: Nivel, viaturas: number): Mundo {
  const m = new Mundo({ semente, modo: "operacao", nivel });
  const r = new Sorteio(semente * 31 + 7);
  m.criarVeiculo("fugitivo", true, nivel);
  for (let i = 0; i < viaturas; i++) {
    const f = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    for (let j = 11; j > 0; j--) {
      const k = r.inteiro(0, j);
      [f[j], f[k]] = [f[k]!, f[j]!];
    }
    m.criarVeiculo("policia", true, nivel, f.slice(0, 4));
  }
  const vazio = new Map();
  let n = 0;
  while (!m.fim && n++ < 60 * 60 * 9) {
    m.passo(vazio);
    m.eventos.length = 0;
  }
  return m;
}
export function serie(qtd: number, nivel: Nivel, viaturas: number, base = 1): Resultado {
  const r: Resultado = { fugitivo: 0, total: 0, motivos: {}, tempo: 0, distancia: 0, pontosF: 0, pontosP: 0 };
  for (let i = 0; i < qtd; i++) {
    const m = partida(base * 1000 + i * 17 + 3, nivel, viaturas);
    const motivo = m.fim?.motivo ?? "tempo";
    r.total++;
    if (m.fim?.vencedor === "fugitivo") r.fugitivo++;
    r.motivos[motivo] = (r.motivos[motivo] ?? 0) + 1;
    r.tempo += m.tempo / qtd;
    r.distancia += m.fugitivo!.s / qtd;
    r.pontosF += m.fugitivo!.pontos / qtd;
    r.pontosP += m.veiculos.filter((v) => !v.fug && !v.reforco).reduce((a, v) => a + v.pontos, 0) / qtd / viaturas;
  }
  return r;
}
/** divide as partidas entre os processadores do computador e soma tudo */
async function emPartes(qtd: number, niveis: Nivel[], viaturas: number, inicio: number): Promise<void> {
  const parte = 25, fila = niveis.flatMap((n) => Array.from({ length: Math.ceil(qtd / parte) }, (_, i) => ({ n, base: inicio + i + 1, q: Math.min(parte, qtd - i * parte) })));
  const soma = new Map<Nivel, Resultado[]>(niveis.map((n) => [n, []]));
  const t = Date.now();
  await Promise.all(Array.from({ length: Math.max(1, Math.min(8, cpus().length)) }, async () => {
    for (let f = fila.shift(); f; f = fila.shift()) {
      const { stdout } = await promisify(execFile)(process.execPath, ["--import", "tsx", process.argv[1]!, String(f.q), f.n, String(viaturas), String(f.base)]);
      soma.get(f.n)!.push(JSON.parse(stdout) as Resultado);
    }
  }));
  let ruim = false;
  for (const [n, l] of soma) {
    const total = l.reduce((a, r) => a + r.total, 0), fug = l.reduce((a, r) => a + r.fugitivo, 0), media = (k: "tempo" | "distancia" | "pontosF" | "pontosP") => (l.reduce((a, r) => a + r[k] * r.total, 0) / total).toFixed(0);
    const motivos: Record<string, number> = {};
    for (const r of l) for (const [k, v] of Object.entries(r.motivos)) motivos[k] = (motivos[k] ?? 0) + v;
    const taxa = (100 * fug) / total, ok = taxa >= 40 && taxa <= 60;
    ruim ||= !ok;
    console.log(`${ok ? "certo" : "FORA "} ${n.padEnd(8)} fugitivo venceu ${taxa.toFixed(1)}% de ${total} | média ${media("tempo")} s, ${media("distancia")} m |`, JSON.stringify(motivos), `| pontos: fugitivo ${media("pontosF")}, polícia ${media("pontosP")}`);
  }
  console.log(`em ${((Date.now() - t) / 1000).toFixed(0)} s; o esperado é de 40% a 60%`);
  if (ruim) process.exitCode = 1;
}
if (process.argv[1]?.endsWith("equilibrio.ts")) {
  const [, , q, n, v, base] = process.argv;
  if (base) console.log(JSON.stringify(serie(Number(q), n as Nivel, Number(v), Number(base))));
  else await emPartes(Number(q ?? 200), !n || n === "todos" ? ["facil", "normal", "dificil"] : [n as Nivel], Number(v ?? 3), Number(process.env.SORTE ?? 0));
}
