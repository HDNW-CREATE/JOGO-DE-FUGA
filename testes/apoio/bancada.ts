import { B, FUNCOES, ITENS, Mundo, TAMANHO, TRANSITO, comandoVazio, novoCarro, type Comando, type Evento, type TipoObst, type Veiculo } from "../../pacotes/regras/src/index.ts";

/** Uma estrada vazia, com um fugitivo e uma viatura controlados pelo teste. */
export class Bancada {
  readonly m: Mundo;
  readonly f: Veiculo;
  readonly p: Veiculo;
  readonly cf: Comando = comandoVazio();
  readonly cp: Comando = comandoVazio();
  readonly eventos: Evento[] = [];
  private proximo = 90000;
  constructor(op: { s?: number; v?: number; online?: boolean; funcoes?: number[] } = {}) {
    const m = (this.m = new Mundo({ semente: 12345, modo: "operacao", nivel: "normal", online: op.online ?? false }));
    const q = m.pista;
    q.obstaculos.length = 0;
    q.itens.length = 0;
    q.fichas.length = 0;
    q.transito.length = 0;
    q.zonas.length = 0;
    q.curva.fill(0);
    this.f = m.criarVeiculo("fugitivo", false);
    this.p = m.criarVeiculo("policia", false, "normal", op.funcoes ?? [0, 1, 2, 3]);
    this.f.s = this.f.as = op.s ?? 1000;
    this.f.x = this.f.ax = -1.75;
    this.f.v = op.v ?? 50;
    this.p.s = this.p.as = this.f.s - 200;
    this.p.x = this.p.ax = 5.25;
    this.p.v = 40;
    this.p.energia = 100;
  }
  por(tipo: TipoObst, ds: number, x = this.f.x, dado = 0): number {
    const [larg, comp] = TAMANHO[tipo];
    const id = this.proximo++;
    this.m.pista.obstaculos.push({ id, tipo, s: this.f.s + ds, x, larg, comp, dado });
    this.m.pista.obstaculos.sort((a, b) => a.s - b.s);
    return id;
  }
  carro(tipo: (typeof TRANSITO)[number], ds: number, faixa: number, v: number): void {
    this.m.carros.push(novoCarro(this.proximo++, TRANSITO.indexOf(tipo), 0, this.f.s + ds, faixa, v));
  }
  item(nome: (typeof ITENS)[number]): void {
    this.f.item0 = ITENS.indexOf(nome);
    this.usarF(0);
  }
  usarF(i: number): void {
    this.cf.usar = i;
    this.anda(1 / 60);
    this.cf.usar = -1;
    this.anda(1 / 60);
  }
  usarP(i: number): void {
    this.cp.usar = i;
    this.anda(1 / 60);
    this.cp.usar = -1;
    this.anda(1 / 60);
  }
  anda(seg: number, cada?: () => void): this {
    const mapa = new Map([[this.f.id, this.cf], [this.p.id, this.cp]]);
    for (let i = 0; i < Math.round(seg * 60); i++) {
      this.m.passo(mapa);
      this.eventos.push(...this.m.eventos);
      this.m.eventos.length = 0;
      cada?.();
    }
    return this;
  }
  teve(t: Evento["t"], a?: number): boolean {
    return this.eventos.some((e) => e.t === t && (a === undefined || e.a === a));
  }
  /** põe a viatura colada no fugitivo */
  cola(ds: number, dx: number): void {
    this.p.s = this.p.as = this.f.s - ds;
    this.p.x = this.p.ax = this.f.x + dx;
    this.p.v = this.f.v;
  }
}
export const funcao = (n: (typeof FUNCOES)[number]): number => FUNCOES.indexOf(n);
export { B };
