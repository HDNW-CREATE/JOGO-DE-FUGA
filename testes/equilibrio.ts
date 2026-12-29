/**
 * Joga partidas inteiras entre robôs do mesmo nível e mostra quem venceu.
 * Uso: npx tsx testes/equilibrio.ts [partidas] [nivel|todos] [viaturas]
 */
import { Mundo, Pista, Sorteio, type Nivel } from "../pacotes/regras/src/index.ts";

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
if (process.argv[1]?.endsWith("equilibrio.ts")) {
  void Pista;
  const qtd = Number(process.argv[2] ?? 200);
  const niveis: Nivel[] = !process.argv[3] || process.argv[3] === "todos" ? ["facil", "normal", "dificil"] : [process.argv[3] as Nivel];
  const vs = process.argv[4] ? [Number(process.argv[4])] : [3];
  for (const n of niveis)
    for (const v of vs) {
      const t = Date.now();
      const r = serie(qtd, n, v);
      console.log(`${n.padEnd(8)} ${v} viatura(s): fugitivo venceu ${((100 * r.fugitivo) / r.total).toFixed(1)}% de ${r.total} | média ${r.tempo.toFixed(0)} s, ${r.distancia.toFixed(0)} m |`,
        JSON.stringify(r.motivos), `| pontos F ${r.pontosF.toFixed(0)} P ${r.pontosP.toFixed(0)} | ${((Date.now() - t) / 1000).toFixed(1)} s`);
    }
}
