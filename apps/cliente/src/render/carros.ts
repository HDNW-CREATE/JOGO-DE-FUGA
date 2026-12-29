import { DADOS_TRANSITO, TRANSITO, limitar, type Carro, type Mundo, type Veiculo } from "@fuga/regras";
import { seguir } from "./camera.ts";
import type { Estrada } from "./estrada.ts";
import type { Figuras } from "./figuras.ts";
import { TIPO, rgba, type Figura, type Lote } from "./lote.ts";
import type { Luz } from "./luz.ts";
import type { Marcas } from "./marcas.ts";
import { CHAO } from "./lote.ts";

/** distância do centro do carro até o eixo de trás, onde a imagem encosta no chão */
export const TRAS = 1.55;
const ANG = 12 * (Math.PI / 180);

export interface Visual {
  cor: number; // índice da cor (só fugitivo)
  roda: number; // cor das rodas
  faixa: number;
  rastro: number; // cor do nitro
  adesivo: number;
}
/** Estado visual de um carro de jogador: suaviza o que as regras mandam aos saltos. */
export class CarroVisto {
  s = 0; x = 0; y = 0;
  rumo = 0; rola = 0; arfa = 0; mola = 0; vMola = 0;
  fase = 0; // giro da roda
  rodopio = 0;
  nitro = 0;
  freio = 0;
  volante = 0;
  sujo = 0;
  vAnt = 0;
  tNitro = 0;
  chao = 0; // última superfície
  novo = true;
  visual: Visual = { cor: 0, roda: 0, faixa: 0, rastro: 0, adesivo: 0 };
  constructor(public v: Veiculo) {}

  atualizar(alfa: number, dt: number): void {
    const v = this.v;
    this.s = v.as + (v.s - v.as) * alfa;
    this.x = v.ax + (v.x - v.ax) * alfa;
    this.y = v.ay + (v.y - v.ay) * alfa;
    if (this.novo) {
      this.vAnt = v.v;
      this.novo = false;
    }
    const ac = dt > 0 ? limitar((v.v - this.vAnt) / dt, -40, 25) : 0;
    this.vAnt = v.v;
    this.volante = seguir(this.volante, v.volante, 12, dt);
    const rumo = limitar(Math.atan2(v.vx, Math.max(9, v.v)) * 1.25 + this.volante * 0.045, -0.5, 0.5);
    this.rumo = seguir(this.rumo, rumo, 13, dt);
    this.rola = seguir(this.rola, limitar(-v.vx * 0.0052 - this.volante * 0.010, -0.05, 0.05), 9, dt);
    this.arfa = seguir(this.arfa, limitar(-ac * 0.0016, -0.03, 0.05), 8, dt);
    // suspensão: cai no pouso e treme no chão ruim
    const treme = v.superficie >= 1 && v.superficie <= 5 && v.y < 0.02 ? Math.sin(v.s * 2.6) * limitar(v.v / 40, 0, 1) * 0.9 : 0;
    this.vMola += (-this.mola * 190 - this.vMola * 15 + treme * 9) * dt;
    this.mola = limitar(this.mola + this.vMola * dt, -0.09, 0.09);
    this.fase = (this.fase + (v.v * dt) / 0.36) % (Math.PI * 200);
    if (v.tRodopio > 0) this.rodopio += dt * 7.2 * (v.vx >= 0 ? 1 : -1);
    else if (this.rodopio !== 0) {
      const alvo = Math.round(this.rodopio / (Math.PI * 2)) * Math.PI * 2;
      this.rodopio = Math.abs(this.rodopio - alvo) < 0.04 ? 0 : seguir(this.rodopio, alvo, 9, dt);
      if (this.rodopio === alvo) this.rodopio = 0;
    }
    this.nitro = seguir(this.nitro, v.nitroLigado || v.tTurbo > 0 ? 1 : 0, 14, dt);
    this.freio = v.freando > 0.05 ? 1 : 0;
    this.sujo = v.sujeira;
  }
  bater(forca: number): void {
    this.vMola -= forca;
  }
}

/** Piscada da sirene: no máximo 3 por segundo somando as duas cores. Devolve o brilho do vermelho e do azul. */
export function piscada(tempo: number, id: number, fixa: boolean, saida: { v: number; a: number }): void {
  if (fixa) {
    saida.v = saida.a = 0.72;
    return;
  }
  const f = (tempo * 1.4 + id * 0.37) % 1;
  const pulso = (t: number) => (t < 0 || t > 0.5 ? 0 : Math.min(1, Math.sin((t / 0.5) * Math.PI) * 1.5));
  saida.v = pulso(f);
  saida.a = pulso(f - 0.5);
}

export const TINTAS_TRANSITO: readonly (readonly [number, number, number])[] = [
  [0.86, 0.86, 0.84], [0.62, 0.64, 0.66], [0.17, 0.18, 0.20], [0.46, 0.08, 0.08], [0.12, 0.22, 0.42], [0.72, 0.66, 0.52], [0.20, 0.34, 0.30], [0.80, 0.68, 0.18],
];
const RASTROS: readonly (readonly [number, number, number])[] = [[0.35, 0.68, 1.0], [1.0, 0.45, 0.12], [0.30, 1.0, 0.45], [0.92, 0.30, 0.95], [1.0, 0.86, 0.25]];

/** cor do friso do pneu */
const PNEUS: readonly (readonly [number, number, number])[] = [[1, 1, 1], [1, 0.22, 0.16], [1, 1, 1], [0.25, 0.95, 0.5], [1, 0.78, 0.15]];

export class Carros {
  /** cores vindas de configuracao.json */
  cores: [number, number, number][] = [];
  private pisca = { v: 0, a: 0 };
  sireneFixa = false;
  grande = false;
  constructor(readonly fig: Figuras, readonly marcas: Marcas) {}

  private poe(lote: Lote, f: Figura, X: number, Y: number, z: number, giro: number, tipo: number, ordem: number, base: number, dy = 0, esp = false, esc = 1): void {
    lote.mat = rgba(f.t / 255, tipo / 255, this.sujo, tipo === TIPO.objeto ? 0 : 1);
    lote.figura(f, X, Y + dy, z, esc, esp, giro, base, ordem);
  }
  private sujo = 0;
  /** meu carro nesta foto: serve para pôr atrás dele quem está ao lado e vai até mais longe */
  meuZ = -1;
  meuX = 0;
  private aoLado(lote: Lote, z: number, x: number, comp: number, larg: number): void {
    if (this.meuZ > 0 && z < this.meuZ + 0.2 && z + comp > this.meuZ && Math.abs(x - this.meuX) > larg / 2 + 0.7) lote.ordemMin = this.meuZ + 0.2;
  }

  /** Carro de jogador. `tras` = vista de trás (câmera) ou de frente (retrovisor). */
  carro(lote: Lote, chao: Lote, est: Estrada, luz: Luz, c: CarroVisto, tempo: number, euMesmo: boolean, retrovisor: boolean, sombra: number, oclusao: number): void {
    const v = c.v;
    if (!v.ativo) return;
    const sp = retrovisor ? c.s + 1.9 : c.s - TRAS;
    if (!est.por(sp, c.x)) return;
    const X = est.pX, Yc = est.pY, z = est.pZ, corte = est.pCorte, rumoPista = est.pRumo;
    if (z < 1.4) return;
    const tipoCarro = v.fug ? "cupe" : "viatura";
    // sombra de contato e sombra do sol
    if (!v.tDestruido || v.tDestruido > 0) {
      this.marcas.contato(chao, est, luz, c.s, c.x, 2.75, 5.6, 0.95 * oclusao, c.y);
      this.marcas.contato(chao, est, luz, c.s, c.x, 2.15, 4.4, 0.55 * oclusao, c.y);
      if (sombra > 0.02) this.sombraSol(chao, est, luz, c.s, c.x, 2.0, 1.25, sombra);
    }
    let alfa = 1;
    if (!euMesmo && !retrovisor) alfa = limitar((z - 2.3) / 1.6, 0, 1); // nunca tampa a tela
    if (alfa <= 0.01) return;
    if (v.inv > 0 && v.resist > 0 && Math.floor(tempo * 8) % 2 === 0) alfa *= 0.72;
    const Y = Yc + c.y;
    luz.em(c.s, c.x, X, Yc, z, 0.9);
    if (!euMesmo && !retrovisor) this.aoLado(lote, z, c.x, 4.6, 2);
    lote.g = 1;
    lote.corte = corte;
    this.sujo = c.sujo;
    const nivel = v.resist <= 0 || v.tDestruido > 0 ? 2 : v.resist / v.dados.resistencia > 0.66 ? 0 : v.resist / v.dados.resistencia > 0.33 ? 1 : 2;
    const tinta = v.fug ? this.cores[c.visual.cor % this.cores.length]! : ([0.08, 0.085, 0.095] as const);
    const fx = v.fug ? c.visual.faixa * 0.1 : 1;
    const corBase = rgba(fx, 1, 0, alfa), corTopo = rgba(fx, 1, 1, alfa);
    const luzC = luz.cor(0.92);
    lote.cor = 0xffffffff;
    lote.luz = luzC;
    lote.lado = rgba(luz.verm, luz.azul, 0, luz.solAqui);
    lote.tinta = v.fug ? rgba(tinta[0]!, tinta[1]!, tinta[2]!, 1) : 0;
    const brilho = this.pisca;
    piscada(tempo, v.id, this.sireneFixa, brilho);
    const sir = !v.fug && v.sirene && v.tDestruido <= 0 ? 1 : 0;

    // rodopio: figuras em volta do carro
    if (c.rodopio !== 0 && Math.abs(Math.sin(c.rodopio / 2)) > 0.17) {
      const k = ((Math.round(c.rodopio / (Math.PI / 4)) % 8) + 8) % 8;
      const f = this.fig[`${tipoCarro}_giro${nivel > 0 ? 2 : 0}_${k}`]!;
      this.poe(lote, f, X, Y + 0.70, z, 0, TIPO.carro, z, Yc);
      lote.corAltura(corBase, corTopo);
      return;
    }
    if (retrovisor) {
      const k = limitar(Math.round(1 + c.rumo * 5 + (X / z) * 1.6), 0, 2);
      const f = this.fig[`${tipoCarro}_frente_${k}`]!;
      this.poe(lote, f, X, Y, z, -c.rola, TIPO.carro, z, Yc);
      lote.corAltura(corBase, corTopo);
      if (!v.fug || luz.pal.farol > 0.2) {
        const ff = this.fig[`${tipoCarro}_ffarol_${k}`]!;
        lote.cor = rgba(1, 0.97, 0.9, 0.55 + 0.45 * luz.pal.noite);
        this.poe(lote, ff, X, Y, z, -c.rola, TIPO.luz, z - 0.01, Yc);
      }
      if (sir) {
        // de frente as cores trocam de lado
        lote.cor = rgba(1, 0.12, 0.08, brilho.v);
        this.poe(lote, this.fig[`viatura_fverm_${k}`]!, X, Y, z, -c.rola, TIPO.luz, z - 0.02, Yc);
        lote.cor = rgba(0.12, 0.35, 1, brilho.a);
        this.poe(lote, this.fig[`viatura_fazul_${k}`]!, X, Y, z, -c.rola, TIPO.luz, z - 0.02, Yc);
        this.halo(lote, luz, X + 0.4, Y + 1.62, z, 1.5, 1, 0.1, 0.06, brilho.v * 0.8);
        this.halo(lote, luz, X - 0.4, Y + 1.62, z, 1.5, 0.1, 0.3, 1, brilho.a * 0.8);
      }
      return;
    }

    const rel = c.rumo + rumoPista - Math.atan2(X, z) * 0.9;
    const pos = limitar(rel / (ANG / 3), -3, 3);
    const i = Math.round(pos) + 3;
    // a diferença até o ângulo da figura vira um leve esticão: some o degrau entre figuras
    const roda = Math.floor(((c.fase / (Math.PI * 2)) * 15) % 3);
    const ang = c.rola * (1 - limitar(c.y, 0, 1));
    const dy = c.mola * 0.5 + c.arfa * 0.35;
    const usaGrande = this.grande && nivel === 0 && euMesmo;
    const f = this.fig[usaGrande ? `${tipoCarro}_g_${i}` : `${tipoCarro}_d${nivel}_${i}`]!;
    // as rodas ficam no chão e atrás da lataria
    const pn = PNEUS[v.fug ? c.visual.roda % PNEUS.length : 0]!;
    lote.cor = rgba(pn[0], pn[1], pn[2], alfa);
    if (v.fug && c.visual.roda > 0) lote.luz = luz.cor(2.1);
    this.poe(lote, this.fig[`${tipoCarro}_roda${roda}_${i}`]!, X, Y, z, 0, TIPO.objeto, z + 0.004, Yc);
    lote.luz = luzC;
    lote.g = usaGrande ? (v.fug ? (i < 4 ? 3 : 5) : i < 4 ? 7 : 9) : 1;
    this.poe(lote, f, X, Y, z, ang, TIPO.carro, z, Yc, dy);
    lote.corAltura(corBase, corTopo);
    lote.g = 1;
    this.sujo = 0;
    if (v.fug && c.visual.adesivo > 0 && z < 60) {
      const ad = this.fig[`adesivo${c.visual.adesivo}`];
      if (ad) {
        lote.cor = rgba(1, 1, 1, alfa * 0.94);
        this.poe(lote, ad, X - 0.40 + (i - 3) * 0.03, Y + 1.02, z, ang, TIPO.objeto, z - 0.003, Yc, dy);
      }
    }
    // lanternas acesas à noite, freio mais forte
    const lan = Math.max(luz.pal.farol * 0.42, c.freio);
    if (lan > 0.02) {
      lote.cor = rgba(1, 0.30, 0.22, lan * alfa);
      this.poe(lote, this.fig[`${tipoCarro}_freio_${i}`]!, X, Y, z, ang, TIPO.luz, z - 0.004, Yc, dy);
      const pE = f.pontos["freioE"], pD = f.pontos["freioD"];
      if (pE && pD && luz.pal.noite > 0.2) {
        this.halo(lote, luz, X + pE[0], Y + pE[1] + dy, z, 0.55, 1, 0.08, 0.04, lan * 0.5 * alfa * luz.pal.noite);
        this.halo(lote, luz, X + pD[0], Y + pD[1] + dy, z, 0.55, 1, 0.08, 0.04, lan * 0.5 * alfa * luz.pal.noite);
      }
    }
    if (sir) {
      lote.cor = rgba(1, 0.14, 0.10, brilho.v * alfa);
      this.poe(lote, this.fig[`viatura_verm_${i}`]!, X, Y, z, ang, TIPO.luz, z - 0.005, Yc, dy);
      lote.cor = rgba(0.14, 0.38, 1, brilho.a * alfa);
      this.poe(lote, this.fig[`viatura_azul_${i}`]!, X, Y, z, ang, TIPO.luz, z - 0.005, Yc, dy);
      const gE = f.pontos["giroE"], gD = f.pontos["giroD"];
      if (gE && gD) {
        const h = euMesmo ? 0.26 : 0.7;
        this.halo(lote, luz, X + gE[0], Y + gE[1], z, euMesmo ? 0.8 : 1.2, 1, 0.1, 0.06, brilho.v * h * alfa);
        this.halo(lote, luz, X + gD[0], Y + gD[1], z, euMesmo ? 0.8 : 1.2, 0.1, 0.3, 1, brilho.a * h * alfa);
      }
    }
    // chama do nitro ou do turbo
    if (c.nitro > 0.03) {
      const r = v.fug ? RASTROS[c.visual.rastro % RASTROS.length]! : ([0.45, 0.75, 1] as const);
      const ch = this.fig["chama"]!;
      for (const p of ["nitroE", "nitroD"]) {
        const q = f.pontos[p];
        if (!q) continue;
        const t = (0.72 + 0.34 * Math.abs(Math.sin(tempo * 61 + q[0] * 9)) + 0.12 * Math.sin(tempo * 97)) * c.nitro;
        lote.cor = rgba(r[0]!, r[1]!, r[2]!, 0.95 * alfa);
        this.poe(lote, ch, X + q[0], Y + Math.max(0.24, q[1] + 0.26), z, 0, TIPO.luz, z - 0.03, Yc, 0, false, t * 0.62);
        this.halo(lote, luz, X + q[0], Y + 0.26, z, 0.62, r[0]!, r[1]!, r[2]!, 0.30 * c.nitro * alfa);
      }
    }
    // proteção
    const esc = v.tBlind > 0 ? v.tBlind : v.tBlindTat;
    if (esc > 0) {
      const b = this.fig["bolha"]!;
      const a = (0.5 + 0.12 * Math.sin(tempo * 7)) * limitar(esc * 1.5, 0, 1) * alfa;
      lote.cor = v.fug ? rgba(1, 0.80, 0.16, a) : rgba(0.45, 0.80, 1, a);
      this.poe(lote, b, X, Y - 0.02, z, 0, TIPO.luz, z - 0.04, Yc, 0, false, 1);
    }
  }

  halo(lote: Lote, luz: Luz, X: number, Y: number, z: number, raio: number, r: number, g: number, b: number, f: number): void {
    if (f < 0.02) return;
    const h = this.marcas.fig["halo"]!;
    // na neblina e na chuva o halo cresce
    const e = raio * (1 + luz.pal.nevoa[0]! * 60);
    lote.cor = rgba(r, g, b, f * 0.8);
    lote.mat = rgba(0, TIPO.luz / 255, 0, 1);
    lote.luz = rgba(0, 0, 0, luz.n * 0.5);
    lote.quatro(z - 0.05, X - e, Y - e, z, X + e, Y - e, z, X + e, Y + e, z, X - e, Y + e, z, h.u0, h.v1, h.u1, h.v1, h.u1, h.v0, h.u0, h.v0, -99);
  }

  /** sombra comprida de carro: mancha macia puxada para o lado contrário do sol */
  private sombraSol(chao: Lote, est: Estrada, luz: Luz, s: number, x: number, larg: number, alt: number, forca: number): void {
    const m = this.marcas;
    const ds = m.sz * alt, dx = m.sx * alt;
    const L = Math.hypot(ds, dx);
    if (L < 0.3) return;
    const f = m.fig["sombraq"]!;
    m.mancha(chao, est, luz, f, s + ds * 0.5, x + dx * 0.55, larg * 1.35 + Math.abs(dx) * 0.8, 4.6 + Math.abs(ds), CHAO.sombra, rgba(1, 1, 1, forca * 0.62), 0.013);
  }

  /** Veículo de trânsito. */
  transito(lote: Lote, chao: Lote, est: Estrada, luz: Luz, t: Carro, alfa: number, tempo: number, retrovisor: boolean, sombra: number, oclusao: number, encantado: boolean): void {
    const nome = TRANSITO[t.tipo]!;
    const D = DADOS_TRANSITO[nome];
    const s = t.as + (t.s - t.as) * alfa, x = t.ax + (t.x - t.ax) * alfa;
    if (!est.por(retrovisor ? s + D.c / 2 : s - D.c / 2, x)) return;
    const X = est.pX, Y = est.pY, z = est.pZ, corte = est.pCorte;
    if (z < 1.3) return;
    let a = limitar((z - 2.3) / 1.6, 0, 1);
    if (retrovisor) a = limitar((z - 1.4) / 1, 0, 1);
    if (a <= 0.01) return;
    this.marcas.contato(chao, est, luz, s, x, D.l * 1.32, D.c * 1.2, 0.95 * oclusao);
    if (sombra > 0.02) this.sombraSol(chao, est, luz, s, x, D.l, D.grande ? 2.8 : 1.3, sombra);
    luz.em(s, x, X, Y, z, 1);
    if (!retrovisor) this.aoLado(lote, z, x, D.c, D.l);
    lote.g = 1;
    lote.corte = corte;
    lote.luz = luz.cor(0.92);
    lote.lado = rgba(luz.verm, luz.azul, 0, luz.solAqui);
    const c = TINTAS_TRANSITO[(t.cor + t.id) % TINTAS_TRANSITO.length]!;
    lote.tinta = rgba(c[0], c[1], c[2], 1);
    this.sujo = 0.12;
    lote.cor = rgba(1, 1, 1, a);
    if (retrovisor) {
      const f = this.fig[`t_${nome}_f`]!;
      this.poe(lote, f, X, Y, z, 0, TIPO.carro, z, Y);
      if (luz.pal.farol > 0.2) for (const lado of [-1, 1]) this.halo(lote, luz, X + lado * D.l * 0.34, Y + 0.75, z, 0.42, 1, 0.95, 0.82, 0.75 * luz.pal.farol * a);
      return;
    }
    // ângulo em que a câmera vê o veículo: 0, 13 ou 27 graus
    const vis = -Math.atan2(X, z) + est.pRumo * 0.9 + (t.batido > 0 ? t.ang : 0);
    const g = Math.abs(vis) * 57.3;
    const k = g < 6.5 ? 0 : g < 20 ? 1 : 2;
    const esp = vis < 0;
    const f = this.fig[`t_${nome}_${k}`]!;
    const tomba = t.batido > 0 ? limitar(Math.sin(t.ang) * 0.12, -0.1, 0.1) : t.balanco * 0.02 * Math.sin(tempo * 6);
    this.poe(lote, f, X, Y, z, tomba, TIPO.carro, z, Y, Math.sin(tempo * 9 + t.id) * 0.006, esp);
    this.sujo = 0;
    const ponto = (n: string): readonly [number, number] | null => {
      const q = f.pontos[esp ? (n.endsWith("E") ? n.slice(0, -1) + "D" : n.slice(0, -1) + "E") : n];
      return q ? [esp ? -q[0] : q[0], q[1]] : null;
    };
    const lan = Math.max(luz.pal.farol * 0.55, t.freio ? 1 : 0);
    if (lan > 0.05) for (const n of ["freioE", "freioD"]) {
      const q = ponto(n);
      if (q) {
        this.halo(lote, luz, X + q[0], Y + q[1], z, 0.16 + 0.10 * lan, 1, 0.16, 0.08, lan * a);
        if (luz.pal.noite > 0.2 || t.freio) this.halo(lote, luz, X + q[0], Y + q[1], z, 0.62, 1, 0.10, 0.05, lan * 0.36 * a);
      }
    }
    if ((t.seta !== 0 && t.tSeta > -1) || t.batido > 0) {
      if (Math.floor(tempo * 2.8) % 2 === 0) for (const n of t.batido > 0 ? ["setaE", "setaD"] : t.seta < 0 ? ["setaE"] : ["setaD"]) {
        const q = ponto(n);
        if (q) {
          this.halo(lote, luz, X + q[0], Y + q[1], z, 0.24, 1, 0.62, 0.1, 1 * a);
          this.halo(lote, luz, X + q[0], Y + q[1], z, 0.8, 1, 0.55, 0.05, 0.5 * a);
        }
      }
    }
    if (encantado) this.halo(lote, luz, X, Y + 1, z, 1.6, 0.2, 1, 0.5, 0.25);
  }
}

/** Guarda o estado visual de cada carro de jogador. */
export class Garagem {
  readonly por = new Map<number, CarroVisto>();
  readonly visuais = new Map<number, Visual>();
  atualizar(m: Mundo, alfa: number, dt: number): void {
    for (const v of m.veiculos) {
      let c = this.por.get(v.id);
      if (!c) {
        c = new CarroVisto(v);
        this.por.set(v.id, c);
      }
      c.v = v;
      const vis = this.visuais.get(v.id);
      if (vis) c.visual = vis;
      c.atualizar(alfa, dt);
    }
    if (this.por.size > m.veiculos.length) for (const id of this.por.keys()) if (!m.veiculos.some((v) => v.id === id)) this.por.delete(id);
  }
}
