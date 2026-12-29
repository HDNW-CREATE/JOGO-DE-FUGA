import { B } from "./balance.ts";
import type { Lado } from "./tipos.ts";

/** Estado completo de um carro de jogador ou robô. Só números, para viajar pela rede. */
export class Veiculo {
  id = 0;
  lado: Lado = "fugitivo";
  robo = false;
  /** viatura de reforço, que vai embora sozinha */
  reforco = false;
  ativo = true;

  // movimento
  s = 0; x = 0; y = 0; vy = 0; v = 0; vx = 0;
  // posição do passo anterior, para desenhar liso
  as = 0; ax = 0; ay = 0;
  volante = 0; freando = 0; acelerando = 0;

  resist = 100;
  nitro = 0; nitroLigado = 0;
  energia = 0;
  inv = 0;

  // efeitos (segundos que faltam)
  tLama = 0; tAqua = 0; tOleo = 0; dirOleo = 1; tPregos = 0; tFio = 0; tRodopio = 0; tProtecao = 0; tSemNitro = 0; tSemPoder = 0; tBuraco = 0;
  tBlind = 0; tFumaca = 0; tIma = 0; tTodoTerreno = 0; tBloqueador = 0; tIsca = 0; tReflexo = 0; reforcado = 0;
  tTurbo = 0; tBlindTat = 0; tDestruido = 0; tVida = 0;
  tVacuo = 0; tNaOficina = 0;
  sirene = 0; holofote = 0;
  sujeira = 0;
  superficie = 0; // 0 asfalto, 1 terra, 2 lama, 3 água, 4 areia, 5 folhas, 6 no ar, 7 óleo

  // mochila do fugitivo e funções da polícia
  item0 = 0; item1 = 0; item2 = 0;
  func0 = 0; func1 = 0; func2 = 0; func3 = 0;
  rec0 = 0; rec1 = 0; rec2 = 0; rec3 = 0;

  // funções que miram
  tToque = 0; tPulso = 0; xPulso = 0; tGanchoAviso = 0; tGancho = 0; zigGancho = 0; ladoGancho = 0;

  pontos = 0; fichas = 0; danoCausado = 0;
  usouBotao = -1; // último botão usado (evita repetir enquanto segura)

  get fug(): boolean {
    return this.lado === "fugitivo";
  }
  get dados() {
    return this.lado === "fugitivo" ? B.carro.fugitivo : B.carro.viatura;
  }
  get vivo(): boolean {
    return this.ativo && this.tDestruido <= 0;
  }
  itens(): [number, number, number] {
    return [this.item0, this.item1, this.item2];
  }
  funcoes(): [number, number, number, number] {
    return [this.func0, this.func1, this.func2, this.func3];
  }
  recargas(): [number, number, number, number] {
    return [this.rec0, this.rec1, this.rec2, this.rec3];
  }
  porItem(i: number, v: number): void {
    if (i === 0) this.item0 = v;
    else if (i === 1) this.item1 = v;
    else this.item2 = v;
  }
  porRecarga(i: number, v: number): void {
    if (i === 0) this.rec0 = v;
    else if (i === 1) this.rec1 = v;
    else if (i === 2) this.rec2 = v;
    else this.rec3 = v;
  }
}

/** Campos enviados pela rede, com a precisão de cada um (casas decimais = 1/escala). */
export const CAMPOS_REDE = [
  ["s", 1000], ["x", 1000], ["y", 1000], ["vy", 100], ["v", 1000], ["vx", 1000], ["volante", 100], ["freando", 10], ["acelerando", 10],
  ["resist", 10], ["nitro", 10], ["nitroLigado", 1], ["energia", 10], ["inv", 100],
  ["tLama", 100], ["tAqua", 100], ["tOleo", 100], ["dirOleo", 1], ["tPregos", 100], ["tFio", 100], ["tRodopio", 100], ["tProtecao", 100],
  ["tSemNitro", 100], ["tSemPoder", 100], ["tBuraco", 100], ["tBlind", 100], ["tFumaca", 100], ["tIma", 100], ["tTodoTerreno", 100],
  ["tBloqueador", 100], ["tIsca", 100], ["tReflexo", 100], ["reforcado", 1], ["tTurbo", 100], ["tBlindTat", 100], ["tDestruido", 100],
  ["tVacuo", 100], ["sirene", 1], ["holofote", 1], ["sujeira", 100], ["superficie", 1],
  ["item0", 1], ["item1", 1], ["item2", 1], ["func0", 1], ["func1", 1], ["func2", 1], ["func3", 1],
  ["rec0", 10], ["rec1", 10], ["rec2", 10], ["rec3", 10], ["tToque", 100], ["tPulso", 100], ["xPulso", 100], ["tGanchoAviso", 100], ["tGancho", 100],
  ["pontos", 1], ["fichas", 1], ["usouBotao", 1],
] as const satisfies readonly (readonly [keyof Veiculo, number])[];

export function codificarVeiculo(v: Veiculo): number[] {
  const out: number[] = [v.id];
  for (const [c, e] of CAMPOS_REDE) out.push(Math.round((v[c] as number) * e));
  return out;
}
export function aplicarVeiculo(v: Veiculo, d: readonly number[]): void {
  let i = 1;
  for (const [c, e] of CAMPOS_REDE) (v as unknown as Record<string, number>)[c] = d[i++]! / e;
}
