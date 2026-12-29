import { T } from "../textos/texto.ts";
import {
  B, Mundo, Veiculo, aplicarAmbiente, aplicarCarro, aplicarVeiculo, arredondar, empacotar, limitar, moverCarro, novoCarro,
  type Carro, type Comando, type Evento, type Fim, type Instantaneo, type MsgInicio, type MsgResultado, type TipoEvento,
} from "@fuga/regras";
import type { Partida } from "../jogo/partida.ts";
import type { Visual } from "../render/carros.ts";
import type { Sala } from "./sala.ts";

const DT = B.simulacao.dt;
/** os outros carros são mostrados 100 ms no passado, para andarem lisos */
const ATRASO = 6;
/** se faltar notícia, estima por no máximo 200 ms */
const ESTIMAR = 12;
/** acontecimentos do meu carro que a previsão já mostra na hora */
const PREVISTOS = new Set<TipoEvento>(["raspar", "lama", "poca", "oleo", "buraco", "areia", "cone", "cavalete", "tronco", "barreira", "pedra", "galhos", "salto", "pouso", "caixa", "fio", "pregos", "bloqueio", "transito", "nitro"]);

interface Foto { k: number; ve: Map<number, number[]> }

/** Corrida pela internet: o servidor manda, este código esconde a distância. */
export class Online implements Partida {
  readonly mundo: Mundo;
  readonly online = true;
  readonly treino = false;
  eu: Veiculo;
  alfa = 1;
  contagem = 9;
  ritmo = 1;
  pausada = false;
  guiaX = -99;
  nomes = new Map<number, string>();
  readonly eventos: Evento[] = [];
  resultado: MsgResultado | null = null;
  fim: Fim | null = null;
  /** diferença entre o que eu previ e o que o servidor disse; some aos poucos */
  desvioS = 0;
  desvioX = 0;
  /** quantas correções grandes aconteceram (mostrado no painel de testes) */
  correcoes = 0;
  private fotos: Foto[] = [];
  private visto = -1; // passo do servidor que está sendo mostrado para os outros carros
  private ultimaFoto = 0;
  private seq = 0;
  private pendentes: Comando[] = [];
  private enviar: number[][] = [];
  private acumulado = 0;
  private usar = -1;
  private jaMostrei = new Map<TipoEvento, number>();
  private fila: Evento[] = [];
  private robos = new Set<number>();
  private carros = new Map<number, Carro>();

  constructor(readonly sala: Sala, readonly inicio: MsgInicio, private meuVisual: Visual) {
    this.mundo = new Mundo({ semente: inicio.semente, modo: inicio.modo, online: true, previsao: true });
    for (const i of inicio.removidos) this.mundo.removidos.add(i);
    for (const i of inicio.itens) this.mundo.itensPegos.add(i);
    for (const i of inicio.fichas) this.mundo.fichasPegas.add(i);
    this.eu = new Veiculo();
    this.eu.id = inicio.meuVeiculo;
    this.eu.ativo = false;
  }
  get roboDe(): ReadonlySet<number> {
    return this.robos;
  }
  visualDe(id: number): Visual | null {
    if (id === this.eu.id) return this.eu.fug ? this.meuVisual : null;
    for (const j of this.sala.estado.jogadores.values()) if (j.veiculo === id) return { cor: j.cor, roda: 0, faixa: 0, rastro: 0, adesivo: 0 };
    return null;
  }
  private assinatura = "";
  /** Refaz a lista de nomes. Devolve true quando algum jogador mudou de lugar, nome ou cor. */
  atualizarNomes(): boolean {
    let nova = `${this.mundo.veiculos.length}`;
    for (const j of this.sala.estado.jogadores.values()) nova += `|${j.veiculo}:${j.apelido}:${j.cor}`;
    if (nova === this.assinatura) return false;
    this.assinatura = nova;
    this.nomes.clear();
    for (const j of this.sala.estado.jogadores.values()) if (j.veiculo >= 0) this.nomes.set(j.veiculo, j.apelido);
    let n = 0;
    for (const v of this.mundo.veiculos) if (!this.nomes.has(v.id)) this.nomes.set(v.id, v.reforco ? T.geral.reforco : `${T.geral.robo} ${++n}`);
    return true;
  }

  // ---------------------------------------------------------------- chegou notícia
  receber(f: Instantaneo): void {
    const m = this.mundo;
    if (f.k < this.ultimaFoto) return;
    this.ultimaFoto = f.k;
    const novos = f.me.length !== m.veiculos.length || f.me.some((d, i) => m.veiculos[i]?.id !== d[0]);
    if (novos) {
      const antes = new Map(m.veiculos.map((v) => [v.id, v]));
      m.veiculos = f.me.map((d) => {
        let v = antes.get(d[0]);
        if (!v) {
          v = d[0] === this.eu.id ? this.eu : new Veiculo();
          v.id = d[0];
          v.lado = d[1] ? "fugitivo" : "policia";
          v.reforco = !!d[3];
          const dado = f.ve.find((q) => q[0] === d[0]);
          if (dado) aplicarVeiculo(v, dado);
          v.ativo = true;
          v.as = v.s;
          v.ax = v.x;
          v.ay = v.y;
        }
        return v;
      });
      this.atualizarNomes();
    }
    this.robos.clear();
    for (const d of f.me) if (d[2]) this.robos.add(d[0]);
    const foto: Foto = { k: f.k, ve: new Map(f.ve.map((d) => [d[0]!, d])) };
    this.fotos.push(foto);
    if (this.fotos.length > 40) this.fotos.shift();
    if (this.visto < 0) this.visto = f.k - ATRASO;

    // trânsito: aceita a posição do servidor e anda até o meu presente
    this.receberTransito(f.tr);
    aplicarAmbiente(m, f);
    if (f.f) this.fim = f.f;
    for (const e of f.ev) this.fila.push(e);

    // meu carro: volta para o que o servidor confirmou e refaz os comandos que ele ainda não viu
    const meu = foto.ve.get(this.eu.id);
    let ack = 0;
    for (let i = 0; i < f.ack.length; i += 2) if (f.ack[i] === this.eu.id) ack = f.ack[i + 1]!;
    if (!meu) return;
    const e = this.eu;
    const s0 = e.s + this.desvioS, x0 = e.x + this.desvioX, as = e.as, ax = e.ax, ay = e.ay, rod = e.tRodopio;
    aplicarVeiculo(e, meu);
    while (this.pendentes.length && this.pendentes[0]!.seq <= ack) this.pendentes.shift();
    m.gravaEventos = false;
    for (const c of this.pendentes) {
      for (const t of m.carros) moverCarro(m, t, DT);
      m.passoPrevisto(e, c);
    }
    m.gravaEventos = true;
    m.eventos.length = 0;
    const ds = s0 - e.s, dx = x0 - e.x;
    if (Math.abs(ds) > 14 || Math.abs(dx) > 4.5 || rod > 0 !== e.tRodopio > 0) this.correcoes++;
    if (Math.abs(ds) > 30 || Math.abs(dx) > 8) {
      // diferença enorme (destruído, voltou para a pista): vai direto
      this.desvioS = this.desvioX = 0;
      e.as = e.s;
      e.ax = e.x;
      e.ay = e.y;
    } else {
      this.desvioS = ds;
      this.desvioX = dx;
      e.as = e.s - (s0 - this.desvioS - as);
      e.ax = e.x - (x0 - this.desvioX - ax);
      e.as = limitar(e.as, e.s - e.v * DT * 1.5, e.s);
      e.ax = limitar(e.ax, e.x - 0.3, e.x + 0.3);
      e.ay = ay;
    }
  }
  private receberTransito(tr: readonly number[][]): void {
    const m = this.mundo;
    const lista: Carro[] = [];
    for (const d of tr) {
      let t = this.carros.get(d[0]!);
      const novo = !t;
      if (!t) {
        t = novoCarro(d[0]!, d[1]!, d[2]!, d[3]! / 100, d[7]!, d[5]! / 100);
        this.carros.set(t.id, t);
      }
      const as = t.as, ax = t.ax;
      aplicarCarro(t, d);
      if (novo) {
        t.as = t.s;
        t.ax = t.x;
      } else {
        t.as = as;
        t.ax = ax;
      }
      lista.push(t);
    }
    m.carros = lista;
    if (this.carros.size > lista.length + 24) {
      const vivos = new Set(lista.map((t) => t.id));
      for (const id of this.carros.keys()) if (!vivos.has(id)) this.carros.delete(id);
    }
  }

  // ---------------------------------------------------------------- a cada quadro
  atualizar(dt: number, c: Comando): void {
    this.eventos.length = 0;
    if (c.usar >= 0) this.usar = c.usar;
    this.contagem = Math.max(0, (this.inicio.comecaEm - this.sala.agoraServidor()) / 1000);
    const m = this.mundo;
    if (this.resultado || this.fim) this.contagem = 0;
    const corre = this.contagem <= 0 && !this.fim && this.sala.situacao === "ligada" && this.eu.ativo && this.fotos.length > 0;
    if (corre) {
      this.acumulado = Math.min(this.acumulado + dt, DT * 8);
      while (this.acumulado >= DT) {
        this.acumulado -= DT;
        const k = arredondar({ ...c, seq: ++this.seq, usar: this.usar });
        this.usar = -1;
        this.pendentes.push(k);
        this.enviar.push(empacotar(k));
        if (this.pendentes.length > 90) this.pendentes.shift();
        m.tempo += DT;
        for (const t of m.carros) {
          t.as = t.s;
          t.ax = t.x;
          moverCarro(m, t, DT);
        }
        this.tempos(DT);
        m.passoPrevisto(this.eu, k);
        for (const e of m.eventos) if (e.v === this.eu.id && PREVISTOS.has(e.t)) {
          this.jaMostrei.set(e.t, m.tempo);
          this.eventos.push(e);
        }
        m.eventos.length = 0;
        if (this.enviar.length >= 2) {
          this.sala.enviar("c", this.enviar);
          this.enviar = [];
        }
      }
      this.alfa = this.acumulado / DT;
    } else this.alfa = 1;
    // a correção some em cerca de 150 ms
    const some = Math.exp(-dt * 9);
    this.desvioS *= some;
    this.desvioX *= some;
    this.outros(dt);
    for (const e of this.fila) {
      if (e.v === this.eu.id && PREVISTOS.has(e.t) && m.tempo - (this.jaMostrei.get(e.t) ?? -9) < 0.9) continue;
      this.eventos.push(e);
    }
    this.fila.length = 0;
    // Reflexo no online: mostra o melhor caminho por alguns segundos
    this.guiaX = this.eu.fug && this.eu.tReflexo > 0 ? this.melhorCaminho() : -99;
  }
  private melhorCaminho(): number {
    const g = this.mundo.pista.guia, s = this.eu.s + 45;
    let a = g[0], b = g[g.length - 1];
    for (const p of g) {
      if (p.s <= s) a = p;
      else {
        b = p;
        break;
      }
    }
    if (!a || !b) return 0;
    return a === b || b.s <= a.s ? a.x : a.x + (b.x - a.x) * limitar((s - a.s) / (b.s - a.s), 0, 1);
  }
  /** Contadores que só servem para desenhar: andam sozinhos entre uma foto e outra. */
  private tempos(dt: number): void {
    const m = this.mundo;
    if (m.heli > 0) m.heli = Math.max(0, m.heli - dt);
    if (m.corredor.t > 0) m.corredor.t = Math.max(0, m.corredor.t - dt);
    if (m.drone.t > 0) m.drone.t = Math.max(0, m.drone.t - dt);
    for (const d of m.dinamicos) {
      d.vida -= dt;
      if (d.espera > 0) d.espera = Math.max(0, d.espera - dt);
    }
  }

  /** Coloca os outros jogadores entre duas fotos do servidor. */
  private outros(dt: number): void {
    const n = this.fotos.length;
    if (!n) return;
    const alvo = this.ultimaFoto - ATRASO;
    this.visto += dt * 60;
    const erro = alvo - this.visto;
    if (Math.abs(erro) > 40) this.visto = alvo;
    else this.visto += erro * Math.min(1, dt * 2.2);
    let b = n - 1;
    while (b > 0 && this.fotos[b - 1]!.k > this.visto) b--;
    const B1 = this.fotos[b]!, A = b > 0 ? this.fotos[b - 1]! : B1;
    for (const v of this.mundo.veiculos) {
      if (v === this.eu) continue;
      const p = A.ve.get(v.id) ?? B1.ve.get(v.id), q = B1.ve.get(v.id) ?? p;
      if (!p || !q) continue;
      const sA = p[1]!;
      aplicarVeiculo(v, q);
      const s1 = v.s, x1 = v.x, y1 = v.y;
      if (this.visto <= B1.k && A !== B1) {
        const t = limitar((this.visto - A.k) / (B1.k - A.k), 0, 1);
        aplicarVeiculo(v, p);
        if (Math.abs(s1 - v.s) < 25 && sA !== undefined) {
          v.s += (s1 - v.s) * t;
          v.x += (x1 - v.x) * t;
          v.y += (y1 - v.y) * t;
        }
      } else {
        const t = limitar(this.visto - B1.k, 0, ESTIMAR) * DT;
        v.s = s1 + v.v * t;
        v.x = limitar(x1 + v.vx * t, -B.pista.limiteAtalho, B.pista.limiteAtalho);
      }
      v.as = v.s;
      v.ax = v.x;
      v.ay = v.y;
    }
    while (this.fotos.length > 3 && this.fotos[1]!.k < this.visto - 30) this.fotos.shift();
  }
  sair(): void {
    this.sala.sair();
  }
}
