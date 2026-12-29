import { B, ITENS, limitar, type Mundo, type Obstaculo, type Veiculo } from "@fuga/regras";
import { piscada, type Carros } from "./carros.ts";
import type { Estrada } from "./estrada.ts";
import type { Figuras } from "./figuras.ts";
import { CHAO, TIPO, rgba, type Figura, type Lote } from "./lote.ts";
import type { Luz } from "./luz.ts";
import type { Marcas } from "./marcas.ts";
import type { Relevo } from "./relevo.ts";

/** Alvo de função policial mostrado na pista enquanto a pessoa segura o botão. */
export interface Mira { s: number; x: number; larg: number; comp: number }

/** Obstáculos, itens, fichas e tudo que as funções da polícia colocam em cena. */
export class Objetos {
  private pisca = { v: 0, a: 0 };
  constructor(readonly fig: Figuras, readonly marcas: Marcas, readonly carros: Carros) {}

  private pe(lote: Lote, est: Estrada, luz: Luz, f: Figura, s: number, x: number, y = 0, esc = 1, tipo: number = TIPO.objeto, brilho = 0, claro = 1, esp = false, giro = 0): boolean {
    if (!est.por(s, x) || est.pZ < 1.4) return false;
    const X = est.pX, Y = est.pY, z = est.pZ;
    luz.em(s, x, X, Y, z, 1);
    // obstáculo nunca fica escondido no escuro
    luz.r = Math.max(luz.r, 0.42); luz.g = Math.max(luz.g, 0.42); luz.b = Math.max(luz.b, 0.42);
    lote.g = 1;
    lote.corte = y > 1 ? -9 : est.pCorte;
    lote.cor = rgba(1, 1, 1, limitar((z - 1.4) / 1.6, 0, 1));
    lote.luz = luz.cor(claro);
    lote.lado = rgba(luz.verm * 0.8, luz.azul * 0.8, 0, luz.solAqui);
    lote.tinta = 0;
    lote.mat = rgba(f.t / 255, tipo / 255, 0, brilho);
    lote.figura(f, X, Y + y, z, esc, esp, giro, Y);
    return true;
  }

  desenhar(lote: Lote, chao: Lote, est: Estrada, luz: Luz, rel: Relevo, m: Mundo, eu: Veiculo, tempo: number, s0: number, s1: number, oclusao: number, sombra: number): void {
    m.cadaObstaculo(s0, s1, (o) => this.obstaculo(lote, chao, est, luz, rel, m, eu, o, tempo, oclusao, sombra));
    this.coletaveis(lote, chao, est, luz, m, eu, tempo, s0, s1, oclusao);
  }

  private obstaculo(lote: Lote, chao: Lote, est: Estrada, luz: Luz, rel: Relevo, m: Mundo, eu: Veiculo, o: Obstaculo, tempo: number, oc: number, sombra: number): void {
    const M = this.marcas, F = this.fig;
    const B1 = rgba(1, 1, 1, 1);
    const din = o as Obstaculo & { espera?: number; vida?: number };
    switch (o.tipo) {
      case "lama": M.mancha(chao, est, luz, M.fig["lama"]!, o.s, o.x, o.larg * 1.12, o.comp * 1.1, CHAO.lama, B1, 0.016, 0, o.id % 2 === 0); return;
      case "poca": M.mancha(chao, est, luz, M.fig["poca"]!, o.s, o.x, o.larg * 1.14, o.comp * 1.1, CHAO.poca, B1, 0.016, 0, o.id % 2 === 0); return;
      case "oleo": M.mancha(chao, est, luz, M.fig["oleo"]!, o.s, o.x, o.larg * 1.14, o.comp * 1.12, CHAO.oleo, rgba(1, 1, 1, din.vida !== undefined ? limitar(din.vida, 0, 1) : 1), 0.018, 0, o.id % 2 === 0); return;
      case "buraco": M.mancha(chao, est, luz, M.fig["buraco"]!, o.s, o.x, o.larg * 1.25, o.comp * 1.25, CHAO.comum, B1, 0.018, 0, o.id % 2 === 0); return;
      case "areia": M.mancha(chao, est, luz, M.fig["areia"]!, o.s, o.x, o.larg * 1.15, o.comp * 1.08, CHAO.comum, B1, 0.015, 0, o.id % 2 === 0); return;
      case "galhos": {
        M.mancha(chao, est, luz, M.fig["galhos"]!, o.s, o.x, o.larg * 1.05, o.comp * 1.05, CHAO.comum, B1, 0.018, 0, o.id % 2 === 0);
        this.pe(lote, est, luz, F["n_arb_1"]!, o.s + 1.6, o.x - 1.3, -0.35, 0.55, TIPO.folha, 0, 1.1);
        this.pe(lote, est, luz, F["n_arb_2"]!, o.s - 1.8, o.x + 1.4, -0.4, 0.5, TIPO.folha, 0, 1.1, true);
        return;
      }
      case "quebraMolas": this.lombada(chao, est, luz, o); return;
      case "cone": M.contato(chao, est, luz, o.s, o.x, 0.95, 0.95, 0.8 * oc); this.pe(lote, est, luz, F["o_cone"]!, o.s, o.x, 0, 1, 0, 0, 1.15); return;
      case "barreira":
        M.contato(chao, est, luz, o.s, o.x, 3.9, 1.9, 0.9 * oc);
        this.pe(lote, est, luz, F["o_barreira"]!, o.s, o.x, 0, o.larg / 3.01, 0, 0, 1.1);
        return;
      case "cavalete": {
        const cai = din.espera && din.espera > 0 && din.espera < 5 ? din.espera * 3 : 0;
        M.contato(chao, est, luz, o.s, o.x, 3.0, 1.5, 0.75 * oc, cai);
        this.pe(lote, est, luz, F["o_cavalete"]!, o.s, o.x, cai, 1, 0, 0, 1.15);
        if (Math.floor(tempo * 2.6 + o.id) % 2 === 0) this.luzinha(lote, est, luz, o.s, o.x, 1.32, 0.35, 1, 0.6, 0.1);
        return;
      }
      case "tronco": M.contato(chao, est, luz, o.s, o.x, 4.3, 2.0, 0.95 * oc); this.pe(lote, est, luz, F["o_tronco"]!, o.s, o.x, 0, 1, 0, 0, 1.12, o.id % 2 === 0); return;
      case "pedra": this.pedra(lote, chao, est, luz, rel, m, o, tempo, oc); return;
      case "caixa": {
        const cai = din.espera && din.espera > 0 && din.espera < 5 ? Math.sin(Math.min(1, din.espera / 0.25) * 1.57) * 1.3 : 0;
        M.contato(chao, est, luz, o.s, o.x, 1.7, 1.6, 0.85 * oc, cai);
        this.pe(lote, est, luz, F["o_caixa"]!, o.s, o.x, cai, 1, 0, 0, 1.12, o.id % 2 === 0, cai * 0.3);
        return;
      }
      case "fio": {
        M.contato(chao, est, luz, o.s, o.x, 3.2, 2.0, 0.45 * oc);
        this.pe(lote, est, luz, F["o_fio"]!, o.s, o.x, 0, 1, 0, 0, 1.2);
        const f = Math.sin(tempo * 37 + o.id) * Math.sin(tempo * 23);
        if (f > 0.25) {
          this.luzinha(lote, est, luz, o.s, o.x + Math.sin(tempo * 9) * 1.2, 0.35, 0.9 * f, 0.5, 0.8, 1);
          this.luzinha(lote, est, luz, o.s, o.x + Math.cos(tempo * 7) * 1.1, 0.2, 0.3 * f, 1, 1, 1);
        }
        return;
      }
      case "rampa": M.contato(chao, est, luz, o.s, o.x, 3.6, 7.4, 0.8 * oc); this.pe(lote, est, luz, F["o_rampa"]!, o.s - o.comp / 2, o.x, 0, 1, 0, 0, 1.12); return;
      case "placaObra": {
        const f = F[`obra${o.dado % 10 > 2 ? 0 : o.dado % 10}`]!;
        M.contato(chao, est, luz, o.s, o.x, 0.8, 0.8, 0.6 * oc);
        if (sombra > 0.02) M.sombraDe(chao, est, luz, f, o.s, o.x, 1, false, sombra);
        this.pe(lote, est, luz, f, o.s, o.x, rel.em(o.s, o.x), 1, TIPO.objeto, 0.12, 1.15);
        return;
      }
      case "placaAviso": {
        const f = F[`aviso${limitar(o.dado, 1, 8)}`]!;
        M.contato(chao, est, luz, o.s, o.x, 0.8, 0.8, 0.6 * oc);
        if (sombra > 0.02) M.sombraDe(chao, est, luz, f, o.s, o.x, 1, false, sombra);
        this.pe(lote, est, luz, f, o.s, o.x, rel.em(o.s, o.x), 1.1, TIPO.objeto, 0.12, 1.15);
        return;
      }
      case "setaObra": {
        M.contato(chao, est, luz, o.s, o.x, 3.1, 2.6, 0.9 * oc);
        this.pe(lote, est, luz, F["o_setaobra"]!, o.s, o.x, 0, 1, TIPO.lampada, Math.floor(tempo * 2.4) % 2 ? 1 : 0.15, 1.1, o.dado < 0);
        if (Math.floor(tempo * 2.4) % 2) this.luzinha(lote, est, luz, o.s, o.x, 1.7, 1.5, 1, 0.62, 0.1, 0.5);
        return;
      }
      case "bloqueio": {
        const chega = din.espera && din.espera > 0 && din.espera < 5 ? din.espera : 0;
        const x = o.x + chega * 14 * (o.dado ? 1 : -1);
        M.contato(chao, est, luz, o.s, x, 6.0, 2.7, 1 * oc);
        if (this.pe(lote, est, luz, F["viatura_giro0_2"]!, o.s, x, 0.7, 1, TIPO.objeto, 0, 1.15, o.dado === 1)) {
          piscada(tempo, o.id, this.carros.sireneFixa, this.pisca);
          this.luzinha(lote, est, luz, o.s, x - 0.35, 1.95, 1.7, 1, 0.1, 0.06, this.pisca.v);
          this.luzinha(lote, est, luz, o.s, x + 0.35, 1.95, 1.7, 0.1, 0.3, 1, this.pisca.a);
        }
        return;
      }
      case "pregos": {
        const cresce = din.espera && din.espera > 0 && din.espera < 5 ? 1 - din.espera / 0.6 : 1;
        M.mancha(chao, est, luz, M.fig["sombra"]!, o.s, o.x, 7.4, 1.6, CHAO.sombra, rgba(1, 1, 1, 0.6 * oc));
        lote.tinta = 0;
        if (!est.por(o.s, o.x) || est.pZ < 1.4) return;
        const X = est.pX, Y = est.pY, z = est.pZ, f = F["o_pregos"]!;
        luz.em(o.s, o.x, X, Y, z, 1);
        lote.g = 1; lote.corte = est.pCorte; lote.cor = rgba(1, 1, 1, 1); lote.lado = rgba(luz.verm, luz.azul, 0, 1);
        lote.luz = rgba(Math.max(0.3, luz.r * 0.6), Math.max(0.3, luz.g * 0.6), Math.max(0.3, luz.b * 0.6), luz.n);
        lote.mat = rgba(f.t / 255, 0, 0, 0.12);
        lote.figura(f, X, Y, z, 1, false, 0, Y, z, Math.max(0.05, cresce));
        // faixa refletiva piscando: dá para ver de longe
        M.mancha(chao, est, luz, F["liso"]!, o.s - 0.9, o.x, 7 * cresce, 0.28, CHAO.pintura, Math.floor(tempo * 2.8) % 2 ? rgba(1, 0.25, 0.12, 0.95) : rgba(1, 0.85, 0.2, 0.95), 0.02, 0.6);
        return;
      }
    }
    void eu;
  }

  luzinha(lote: Lote, est: Estrada, luz: Luz, s: number, x: number, y: number, raio: number, r: number, g: number, b: number, f = 0.9): void {
    if (f < 0.02 || !est.por(s, x) || est.pZ < 1.4) return;
    lote.g = 1;
    lote.corte = est.pCorte;
    lote.tinta = 0;
    lote.lado = 0;
    luz.n = luz.nevoa(est.pZ);
    this.carros.halo(lote, luz, est.pX, est.pY + y, est.pZ - 0.03, raio, r, g, b, f);
  }

  private pedra(lote: Lote, chao: Lote, est: Estrada, luz: Luz, rel: Relevo, m: Mundo, o: Obstaculo, tempo: number, oc: number): void {
    const f = this.fig[`o_pedra_${o.id % 3}`]!;
    let x = o.x, y = 0, giro = 0, s = o.s;
    if (o.dado !== 0) {
      const t0 = m.pedras.get(o.id);
      const lado = Math.sign(o.dado) || 1;
      const x0 = lado * 17;
      const p = t0 === undefined ? 0 : limitar((m.tempo - t0) / B.obstaculos.pedra.tempo, 0, 1);
      if (p < 1) {
        // desce o barranco, quica no acostamento e para na faixa
        const q = p * p * (3 - 2 * p) * 0.35 + p * 0.65;
        x = x0 + (o.x - x0) * q;
        const alto = Math.max(rel.em(s, x0), 5.5);
        y = Math.max(rel.em(s, x), alto * (1 - q) * (1 - q)) + Math.abs(Math.sin(q * 11)) * 1.5 * (1 - q);
        giro = -lado * q * 11;
        s = o.s;
        if (t0 === undefined) {
          giro = 0;
          y = Math.max(rel.em(s, x0), 0.2);
        } else if (Math.floor(tempo * 3) % 2 === 0) {
          // aviso no chão: onde a pedra vai parar
          this.marcas.mancha(chao, est, luz, this.fig["alvo"]!, o.s, o.x, 3.4, 5, CHAO.luz, rgba(1, 0.45, 0.1, 0.8), 0.02);
        }
      }
    }
    this.marcas.contato(chao, est, luz, s, x, 2.5, 2.2, 0.95 * oc, y);
    if (!est.por(s, x) || est.pZ < 1.4) return;
    const X = est.pX, Y = est.pY, z = est.pZ;
    luz.em(s, x, X, Y, z, 1);
    lote.g = 1; lote.corte = y > 0.5 ? -9 : est.pCorte; lote.cor = 0xffffffff; lote.tinta = 0;
    lote.lado = rgba(luz.verm, luz.azul, 0, luz.solAqui);
    luz.r = Math.max(luz.r, 0.4); luz.g = Math.max(luz.g, 0.4); luz.b = Math.max(luz.b, 0.4);
    lote.luz = luz.cor(1.12);
    lote.mat = rgba(f.t / 255, 0, 0, 0);
    if (giro) {
      // gira em volta do meio da pedra
      const c = Math.cos(giro), sn = Math.sin(giro), l = f.l / 2, h = f.h / 2, cy = Y + y + h;
      const p = (a: number, b: number): [number, number] => [X + a * c - b * sn, cy + a * sn + b * c];
      const [x0, y0] = p(-l, -h), [x1, y1] = p(l, -h), [x2, y2] = p(l, h), [x3, y3] = p(-l, h);
      lote.quatro(z, x0, y0, z, x1, y1, z, x2, y2, z, x3, y3, z, f.u0, f.v1, f.u1, f.v1, f.u1, f.v0, f.u0, f.v0, Y);
    } else lote.figura(f, X, Y + y, z, 1.05, o.id % 2 === 0, 0, Y);
  }

  /** Quebra-molas: três faixas inclinadas com listras amarelas e pretas. */
  private lombada(chao: Lote, est: Estrada, luz: Luz, o: Obstaculo): void {
    const f = this.fig["liso"]!;
    const n = 12, l = o.larg / n;
    const perfil = [[-0.8, 0.01], [-0.42, 0.13], [0.42, 0.13], [0.8, 0.01]] as const;
    if (!est.por(o.s - 0.8, 0) || est.pZ < 1.2) return;
    const x0 = est.pX, y0 = est.pY, zA = est.pZ;
    if (!est.por(o.s + 0.8, 0)) return;
    const x1 = est.pX, y1 = est.pY;
    luz.em(o.s, o.x, x0, y0, zA, 1);
    const co = est.pCorte;
    chao.mat = rgba(5 / 255, CHAO.comum / 255, 0, 0);
    chao.lado = 0;
    for (let b = 0; b < 3; b++) {
      const [sa, ha] = perfil[b]!, [sb, hb] = perfil[b + 1]!;
      const ta = (sa + 0.8) / 1.6, tb = (sb + 0.8) / 1.6;
      const claro = b === 0 ? 1.12 : b === 1 ? 0.96 : 0.6;
      chao.luz = luz.cor(claro);
      chao.corte = co;
      for (let i = 0; i < n; i++) {
        const a = o.x - o.larg / 2 + i * l;
        chao.cor = i % 2 ? rgba(0.12, 0.12, 0.12, 1) : rgba(0.95, 0.74, 0.12, 1);
        const xa = x0 + (x1 - x0) * ta + a, xb = x0 + (x1 - x0) * tb + a, ya = y0 + (y1 - y0) * ta + ha, yb = y0 + (y1 - y0) * tb + hb;
        const za = zA + 1.6 * ta, zb = zA + 1.6 * tb;
        chao.quatro(za, xa, ya, za, xa + l, ya, za, xb + l, yb, zb, xb, yb, zb, f.u0, f.v1, f.u1, f.v1, f.u1, f.v0, f.u0, f.v0, y0);
      }
    }
  }

  private coletaveis(lote: Lote, chao: Lote, est: Estrada, luz: Luz, m: Mundo, eu: Veiculo, tempo: number, s0: number, s1: number, oc: number): void {
    const fr = this.fig["ficha"]!;
    for (const f of m.pista.fichas) {
      if (f.s < s0) continue;
      if (f.s > s1) break;
      if (m.fichasPegas.has(f.id)) continue;
      if (!est.por(f.s, f.x) || est.pZ < 1.4) continue;
      const X = est.pX, Y = est.pY, z = est.pZ;
      luz.n = luz.nevoa(z);
      const gira = Math.cos(tempo * 2.6 + f.s);
      this.marcas.contato(chao, est, luz, f.s, f.x, 0.8, 0.8, 0.5 * oc);
      lote.g = 1; lote.corte = est.pCorte; lote.cor = rgba(1, 1, 1, eu.fug ? 1 : 0.45); lote.tinta = 0; lote.lado = 0;
      lote.luz = rgba(0.6 - 0.1 * gira, 0.6 - 0.1 * gira, 0.6 - 0.1 * gira, luz.n * 0.8);
      lote.mat = rgba(fr.t / 255, 0, 0, 0.25);
      lote.figura(fr, X, Y + Math.sin(tempo * 2.2 + f.s) * 0.05, z, 1, false, 0, Y, z, 0.35 + 0.65 * Math.abs(gira));
    }
    for (const i of m.pista.itens) {
      if (i.s < s0) continue;
      if (i.s > s1) break;
      if (m.itensPegos.has(i.id)) continue;
      const f = this.fig[`item${i.tipo}`];
      if (!f || !est.por(i.s, i.x) || est.pZ < 1.4) continue;
      const X = est.pX, Y = est.pY, z = est.pZ;
      luz.n = luz.nevoa(z);
      const alvo = m.drone.t > 0 && m.drone.item === i.id;
      const flut = Math.sin(tempo * 2 + i.s) * 0.07;
      this.marcas.contato(chao, est, luz, i.s, i.x, 1.3, 1.3, 0.6 * oc);
      this.marcas.mancha(chao, est, luz, this.marcas.fig["halo"]!, i.s, i.x, 3.2, 3.6, CHAO.luz, i.tipo === 1 ? rgba(0.15, 0.45, 1, 0.5) : rgba(1, 0.72, 0.1, 0.45), 0.015);
      lote.g = 1; lote.corte = est.pCorte; lote.tinta = 0; lote.lado = 0;
      lote.cor = rgba(1, 1, 1, eu.fug ? 1 : 0.55);
      lote.luz = rgba(0.58, 0.58, 0.58, luz.n * 0.7);
      lote.mat = rgba(f.t / 255, 0, 0, 0.3);
      lote.figura(f, X, Y + flut, z, 1, false, Math.sin(tempo * 1.4 + i.s) * 0.06, Y);
      if (alvo) {
        const d = this.fig["o_drone"]!, xs = this.fig["xis"]!;
        lote.cor = 0xffffffff;
        lote.mat = rgba(d.t / 255, 0, 0, 0);
        lote.figura(d, X, Y + 1.9 + m.drone.t * 4, z - 0.1, 1, false, 0, Y);
        lote.mat = rgba(xs.t / 255, 0, 0, 0.8);
        lote.cor = rgba(1, 1, 1, Math.floor(tempo * 6) % 2 ? 1 : 0.4);
        lote.figura(xs, X, Y + 0.1, z - 0.12, 1, false, 0, Y);
      }
    }
    void ITENS;
  }

  /** Helicóptero, mira do pulso, gancho, corredor e mira de quem segura o botão. */
  funcoes(lote: Lote, chao: Lote, est: Estrada, luz: Luz, m: Mundo, eu: Veiculo, tempo: number, mira: readonly Mira[], volumetrica: number, xFug: number, sFug: number): void {
    const f = m.fugitivo;
    if (!f) return;
    const M = this.marcas, F = this.fig;
    if (m.heli > 0) {
      const h = F["o_helicoptero"]!;
      const s = sFug + 34, x = xFug * 0.5 + Math.sin(tempo * 0.7) * 4;
      const xAlvo = m.heliEscondido ? xFug + Math.sin(tempo * 1.9) * 7 : xFug + Math.sin(tempo * 2.4) * 0.5;
      const sAlvo = m.heliEscondido ? sFug + 14 + Math.sin(tempo * 1.3) * 8 : sFug + 1;
      if (est.por(s, x) && est.pZ > 3) {
        const X = est.pX, Y = est.pY + 11 + Math.sin(tempo * 1.1) * 0.5, z = est.pZ;
        luz.em(s, 20, X, Y, z, 0.5);
        lote.g = 1; lote.corte = -9; lote.cor = 0xffffffff; lote.tinta = 0; lote.lado = 0;
        lote.luz = luz.cor(1.1);
        lote.mat = rgba(h.t / 255, 0, 0, 0);
        lote.figura(h, X, Y, z, 1, false, Math.sin(tempo * 0.9) * 0.05, -99);
        if (Math.floor(tempo * 2) % 2) this.carros.halo(lote, luz, X, Y + 0.6, z, 0.7, 1, 0.15, 0.1, 0.9);
        // facho do helicóptero até o chão
        if (volumetrica > 0.02 && est.por(sAlvo, xAlvo) && est.pZ > 1) {
          const X2 = est.pX, Y2 = est.pY, z2 = est.pZ, fa = F["facho"]!;
          lote.cor = rgba(0.85, 0.93, 1, 0.34 * volumetrica);
          lote.mat = rgba(fa.t / 255, TIPO.facho / 255, 0, 1);
          lote.luz = 0;
          lote.quatro(z2 - 0.4, X - 0.3, Y + 0.2, z, X + 0.3, Y + 0.2, z, X2 + 3.2, Y2, z2, X2 - 3.2, Y2, z2, fa.u0, fa.v1, fa.u1, fa.v1, fa.u1, fa.v0 + (fa.v1 - fa.v0) * 0.25, fa.u0, fa.v0 + (fa.v1 - fa.v0) * 0.25, -99);
        }
      }
      M.mancha(chao, est, luz, M.fig["halo"]!, sAlvo, xAlvo, 8.5, 11, CHAO.luz, rgba(0.85, 0.93, 1, 0.75), 0.02);
    }
    for (const v of m.veiculos) {
      if (v.fug || !v.vivo) continue;
      if (v.tPulso > 0) {
        // quadrado amarelo fechando: sair dele cancela
        const p = 1 - v.tPulso / B.funcoes.pulso.mira;
        const l = B.funcoes.pulso.tolerancia * 2;
        M.mancha(chao, est, luz, F["alvo"]!, sFug, v.xPulso, l * (1.25 - 0.25 * p), 7 * (1.25 - 0.25 * p), CHAO.luz, rgba(1, 0.85, 0.15, 0.6 + 0.4 * p), 0.03);
        M.mancha(chao, est, luz, F["liso"]!, sFug, v.xPulso, l * p, 0.35, CHAO.luz, rgba(1, 0.75, 0.1, 0.9), 0.03);
      }
      if (v.tGancho > 0 || v.tGanchoAviso > 0) this.cabo(lote, est, luz, v, f, tempo, xFug, sFug);
      if (v.tToque > 0) M.mancha(chao, est, luz, F["seta"]!, v.s + 3.5, v.x + (xFug - v.x) * 0.5, 2.4, 3.4, CHAO.luz, rgba(1, 0.3, 0.1, 0.55 + 0.35 * Math.sin(tempo * 12)), 0.03);
    }
    if (m.corredor.t > 0) {
      const xs = m.corredor.livre === 0 ? [-5.25, -1.75] : [1.75, 5.25];
      const alfa = m.corredor.t > B.funcoes.semaforo.tempo ? 0.35 + 0.3 * Math.sin(tempo * 9) : 0.55;
      for (let k = 1; k < 9; k++) for (const x of xs) M.mancha(chao, est, luz, F["seta"]!, Math.floor(sFug / 30) * 30 + k * 30, x, 2.2, 6, CHAO.luz, rgba(0.15, 0.9, 0.45, alfa), 0.022);
    }
    for (const a of mira) M.mancha(chao, est, luz, F["alvo"]!, a.s, a.x, a.larg, a.comp, CHAO.luz, rgba(0.35, 0.8, 1, 0.75 + 0.25 * Math.sin(tempo * 8)), 0.025);
    // fugitivo marcado: sinal em cima do carro para todos os policiais
    if (!eu.fug && m.marcado() && est.por(sFug, xFug) && est.pZ > 3) {
      const k = F["marca"]!;
      lote.g = 1; lote.corte = -9; lote.cor = rgba(1, 1, 1, 0.95); lote.tinta = 0; lote.lado = 0; lote.luz = rgba(0.6, 0.6, 0.6, 0);
      lote.mat = rgba(k.t / 255, 0, 0, 0.8);
      lote.figura(k, est.pX, est.pY + 2.1 + Math.sin(tempo * 5) * 0.12, est.pZ, Math.max(0.8, est.pZ / 26), false, 0, -99);
    }
  }

  private cabo(lote: Lote, est: Estrada, luz: Luz, v: Veiculo, f: Veiculo, tempo: number, xFug: number, sFug: number): void {
    if (!est.por(v.s - 1.5, v.x) || est.pZ < 1.2) return;
    const X0 = est.pX, Y0 = est.pY + 1.0, z0 = est.pZ;
    if (!est.por(sFug - 1.5, xFug)) return;
    const X1 = est.pX, Y1 = est.pY + 0.55, z1 = Math.max(1.2, est.pZ);
    const p = v.tGancho > 0 ? 1 : 1 - v.tGanchoAviso / B.funcoes.gancho.aviso;
    const xf = X0 + (X1 - X0) * p, yf = Y0 + (Y1 - Y0) * p, zf = z0 + (z1 - z0) * p;
    const c = this.fig["cabo"]!;
    lote.g = 1; lote.corte = -9; lote.tinta = 0; lote.lado = 0; lote.cor = 0xffffffff;
    lote.luz = rgba(0.6, 0.6, 0.6, 0);
    lote.mat = rgba(c.t / 255, 0, 0, 0.4);
    const n = 6, larg = 0.035, bamb = v.tGancho > 0 ? 0.03 : 0.25;
    let xa = X0, ya = Y0, za = z0;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const xb = X0 + (xf - X0) * t, zb = z0 + (zf - z0) * t, yb = Y0 + (yf - Y0) * t - Math.sin(t * Math.PI) * bamb + Math.sin(tempo * 40 + i) * 0.012;
      const dx = xb - xa, dy = yb - ya, L = Math.hypot(dx, dy) || 1;
      const nx = (-dy / L) * larg, ny = (dx / L) * larg;
      const ord = Math.min(z0, z1) - 0.2;
      lote.quatro(ord, xa - nx, ya - ny, za, xa + nx, ya + ny, za, xb + nx, yb + ny, zb, xb - nx, yb - ny, zb, c.u0, c.v1, c.u1, c.v1, c.u1, c.v0, c.u0, c.v0, -99);
      xa = xb; ya = yb; za = zb;
    }
    void f;
    void luz;
  }
}
