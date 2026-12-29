import { B, limitar, type Pista } from "@fuga/regras";
import type { Estrada } from "./estrada.ts";
import type { Figuras } from "./figuras.ts";
import { CHAO, TIPO, rgba, type Figura, type Lote } from "./lote.ts";
import type { Luz } from "./luz.ts";
import { onda, sorteado, type Relevo } from "./relevo.ts";
import type { Marcas } from "./marcas.ts";

const T = B.pista.trecho;

/** Tudo que fica parado na beira da estrada, sorteado uma vez pela semente da pista. */
export class Cenario {
  n = 0;
  private s = new Float32Array(16000);
  private x = new Float32Array(16000);
  private fig = new Uint16Array(16000);
  private esc = new Float32Array(16000);
  private tipo = new Uint8Array(16000);
  private op = new Uint8Array(16000); // bit 0 espelha, bit 1 faz sombra, bit 2 balança
  private inicio: Uint32Array; // primeiro item de cada trecho de 5 m
  private lista: Figura[] = [];
  private nomes = new Map<string, number>();
  private guarda: Uint8Array; // 0 nada, 1 defensa, 2 mureta; bits 0-1 esquerda, 2-3 direita

  constructor(readonly pista: Pista, readonly rel: Relevo, readonly figs: Figuras) {
    this.inicio = new Uint32Array(pista.n + 2);
    this.guarda = new Uint8Array(pista.n);
    this.semear();
  }
  private id(nome: string): number {
    let i = this.nomes.get(nome);
    if (i === undefined) {
      const f = this.figs[nome];
      if (!f) throw new Error("figura não existe: " + nome);
      i = this.lista.length;
      this.lista.push(f);
      this.nomes.set(nome, i);
    }
    return i;
  }

  private semear(): void {
    const p = this.pista, rel = this.rel;
    const sem = p.semente % 1000003;
    const L = p.comprimento / 4;
    const itens: { s: number; x: number; f: number; e: number; t: number; o: number }[] = [];
    const por = (nome: string, s: number, x: number, e = 1, t: number = TIPO.objeto, o = 0) => itens.push({ s, x, f: this.id(nome), e, t, o });
    let c = 0;
    const r = (): number => sorteado(++c, sem);
    const um = (v: readonly string[]): string => v[Math.floor(r() * v.length)]!;
    const zonas = (tipo: string) => p.zonas.filter((z) => z.tipo === tipo);

    for (let i = 0; i < p.n; i++) {
      const s = i * T;
      const tunel = rel.tunel[i]! || rel.tunel[Math.min(p.n - 1, i + 1)]!;
      const ponte = rel.ponte[i]!;
      const cid = rel.cidade[i]!;
      let sec = p.treino ? 0 : Math.min(3, Math.floor(s / L));
      // mistura os cenários na divisa entre trechos
      const perto = s - Math.round(s / L) * L;
      const k = Math.round(s / L);
      if (!p.treino && k >= 1 && k <= 3 && Math.abs(perto) < 220) sec = r() < 0.5 + perto / 440 ? k : k - 1;
      // curva: o lado de dentro fica limpo para a pista aparecer
      let curv = 0;
      for (let j = i; j < Math.min(p.n, i + 22); j++) curv += p.curva[j]!;
      curv /= 22;
      if (ponte) {
        this.guarda[i] = 2 | (2 << 2);
        continue;
      }
      if (tunel) continue;
      let g = 0;
      for (let l = 0; l < 2; l++) {
        const sinal = l ? 1 : -1;
        const vale = rel.lado[i]! * sinal > 0.18 && sec === 1;
        const fora = curv * sinal < -1 / 620;
        const at = rel.atalho[i]! * sinal > 0, ofi = rel.oficina[i]! * sinal > 0;
        const dentro = Math.max(0, curv * sinal);
        const livre = 10.4 + Math.min(12, dentro * 2300) + (at ? 7 : 0) + (ofi ? 4 : 0);
        if (!at && !ofi && cid < 0.3 && (vale || (sec === 1 && fora))) g |= 1 << (l * 2);
        if (fora && i % 3 === 0 && !ofi && Math.abs(curv) > 1 / 520) por("curva", s + 1, sinal * 9.75, 1, TIPO.objeto, curv > 0 ? 0 : 1);
        // capim e folhas na beira
        if (cid < 0.5) {
          const nCap = sec === 2 ? 2 : 1;
          for (let q = 0; q < nCap; q++) if (r() < (sec === 0 ? 0.85 : sec === 1 ? 0.55 : 0.8)) {
            const x = at ? 17 + r() * 3 : (ofi ? 13 : 9.9) + r() * 3.4;
            por(sec === 2 && r() < 0.55 ? um(["n_arb_0", "n_arb_1", "n_arb_2"]) : um(["n_capim_0", "n_capim_1", "n_capim_2"]), s + r() * 5, sinal * x, 0.55 + r() * 0.6, TIPO.folha, (r() < 0.5 ? 1 : 0) | 4);
          }
          if (r() < 0.10) por(um(["n_ped_0", "n_ped_1", "n_ped_2", "n_ped_3", "n_ped_4"]), s + r() * 5, sinal * (livre + r() * 6), 0.5 + r() * 0.9, TIPO.objeto, r() < 0.5 ? 1 : 0);
        }
        // árvores
        const bosque = onda(i / 13 + l * 50, sem + 91);
        const arv = (x0: number, x1: number, nomes: readonly string[], e0: number, e1: number, sombra = 2) => {
          const x = Math.max(livre + 1, x0) + r() * (x1 - x0);
          por(um(nomes), s + r() * 5, sinal * x, e0 + r() * (e1 - e0), TIPO.folha, (r() < 0.5 ? 1 : 0) | 4 | (x < 27 ? sombra : 0));
        };
        if (cid > 0.4) this.cidade(por, r, um, s, i, sinal, ofi);
        else if (sec === 0) {
          if (r() < 0.10 + bosque * 0.22) arv(12.5, 24, ["n_torta", "n_torta", "n_ipe_a", "n_ipe_r"], 0.6, 1.05);
          if (r() < 0.30) por(um(["n_arb_0", "n_arb_1", "n_arb_2"]), s + r() * 5, sinal * (livre + 1.5 + r() * 16), 0.8 + r() * 0.8, TIPO.folha, (r() < 0.5 ? 1 : 0) | 4);
          if (r() < 0.55) arv(24, 78, ["n_torta", "n_ipe_a", "n_torta", "n_ipe_r", "n_frond_1"], 0.7, 1.25);
          if (r() < 0.09) por("n_cupim", s + r() * 5, sinal * (livre + 1 + r() * 14), 0.7 + r() * 0.6, TIPO.objeto, 2);
          if (l === 0 && i % 9 === 0 && !at) por("o_poste_mad", s, -13.6, 1, TIPO.objeto, 2);
        } else if (sec === 1) {
          if (vale) {
            if (r() < 0.35) arv(17, 40, ["n_eucalipto", "n_araucaria", "n_frond_0"], 0.6, 1.0, 0);
          } else {
            if (r() < 0.12 + bosque * 0.2) arv(13, 20, ["n_araucaria", "n_eucalipto", "n_torta"], 0.55, 0.9);
            if (r() < 0.6) arv(20, 60, ["n_araucaria", "n_eucalipto", "n_frond_0", "n_araucaria"], 0.6, 1.15);
          }
          if (r() < 0.30) por(um(["n_arb_0", "n_arb_1", "n_arb_2"]), s + r() * 5, sinal * (livre + 1.5 + r() * 12), 0.8 + r() * 0.8, TIPO.folha, (r() < 0.5 ? 1 : 0) | 4);
          if (r() < 0.14) por(um(["n_ped_0", "n_ped_1", "n_ped_3"]), s + r() * 5, sinal * (livre + 1 + r() * 5), 0.8 + r() * 1.1, TIPO.objeto, r() < 0.5 ? 1 : 0);
        } else if (sec === 2) {
          if (r() < 0.62) arv(11.5, 17, ["n_embauba", "n_palmeira", "n_frond_0", "n_frond_1"], 0.62, 0.95, 0);
          if (r() < 0.9) arv(17, 34, ["n_frond_0", "n_frond_1", "n_frond_0", "n_embauba", "n_palmeira"], 0.8, 1.25, 0);
          if (r() < 0.7) arv(34, 60, ["n_frond_0", "n_frond_1"], 1.0, 1.5, 0);
        }
      }
      this.guarda[i] = g;
    }
    // construções e placas com lugar certo
    for (const z of zonas("oficina")) {
      por("o_oficina", (z.s0 + z.s1) / 2 + 12, z.dado * 17.5, 1, TIPO.lampada, z.dado > 0 ? 1 : 0);
      por("o_poste", z.s0 + 12, z.dado * 12.6, 1, TIPO.lampada, z.dado > 0 ? 1 : 0);
      por("o_poste", z.s1 - 10, z.dado * 12.6, 1, TIPO.lampada, z.dado > 0 ? 1 : 0);
    }
    for (const z of zonas("tunel")) por("boca", z.s0, 0, 1, TIPO.objeto, 0);
    for (const z of zonas("vento")) for (let s = z.s0 - 30; s < z.s1; s += 120) por("o_biruta", s, z.dado * 9.55, 1, TIPO.objeto, z.dado > 0 ? 0 : 1);
    if (!p.treino) {
      por("painel0", 210, 12.4, 1);
      por("painel1", L + 420, 12.6, 1);
      por("painel3", L * 3 - 770, 12.6, 1);
      por("painel2", L * 3.62, 13.2, 1);
      por("o_torre", L * 0.45, -74, 1);
      por("o_torre", L * 0.45 + 190, -74, 1);
      por("o_torre", L * 0.45 + 380, -74, 1);
      for (let s = 1000; s < p.comprimento; s += 1000) if (rel.ponte[Math.floor(s / T)] === 0 && rel.tunel[Math.floor(s / T)] === 0) por("km", s, 9.8, 0.9);
    }
    por("o_portico", p.comprimento, 0, 1, TIPO.lampada, 0);
    por("divisa", p.comprimento - 0.1, 0, 1, TIPO.objeto, 8);
    itens.sort((a, b) => a.s - b.s);
    this.n = Math.min(itens.length, this.s.length);
    let j = 0;
    for (let i = 0; i < this.n; i++) {
      const q = itens[i]!;
      this.s[i] = q.s; this.x[i] = q.x; this.fig[i] = q.f; this.esc[i] = q.e; this.tipo[i] = q.t; this.op[i] = q.o;
      while (j <= p.n && j * T <= q.s) this.inicio[j++] = i;
    }
    while (j < this.inicio.length) this.inicio[j++] = this.n;
  }

  private cidade(
    por: (n: string, s: number, x: number, e?: number, t?: number, o?: number) => void, r: () => number, um: (v: readonly string[]) => string,
    s: number, i: number, sinal: number, ofi: boolean,
  ): void {
    const fase = Math.round(s / 32) * 32;
    if (Math.abs(s - fase) < 2.5 && !ofi) por("o_poste", fase, sinal * 9.9, 1, TIPO.lampada, sinal > 0 ? 1 : 0);
    if (ofi) return;
    if ((i + (sinal > 0 ? 2 : 0)) % 4 === 0) por(r() < 0.16 ? um(["o_bar", "o_posto"]) : um(["o_casa_0", "o_casa_1", "o_casa_2", "predio0", "predio2"]), s + r() * 3, sinal * (23 + r() * 3), 0.95 + r() * 0.15, TIPO.lampada, r() < 0.5 ? 1 : 0);
    if (r() < 0.4) por(um(["predio0", "predio1", "predio3", "predio2"]), s + r() * 5, sinal * (44 + r() * 34), 0.9 + r() * 0.5, TIPO.lampada, r() < 0.5 ? 1 : 0);
    if (r() < 0.12) por(um(["n_palmeira", "n_ipe_a", "n_ipe_r"]), s + r() * 5, sinal * (12.9 + r()), 0.5 + r() * 0.25, TIPO.folha, 4);
  }

  /** Manda para o lote o que está à vista. `densidade` de 0 a 1 tira parte das plantas em aparelhos fracos. */
  desenhar(lote: Lote, chao: Lote, marcas: Marcas, est: Estrada, luz: Luz, camS: number, dir: number, alcance: number, tempo: number, densidade: number, sombras: number, balanco: number): void {
    const a = dir > 0 ? camS : camS - alcance, b = dir > 0 ? camS + alcance : camS;
    const i0 = this.inicio[limitar(Math.floor(a / T), 0, this.pista.n)]!, i1 = this.inicio[limitar(Math.floor(b / T) + 1, 0, this.pista.n)]!;
    const folhas = luz.pal.solCor[0]! * 0.4;
    for (let i = i0; i < i1; i++) {
      const s = this.s[i]!, x = this.x[i]!, tipo = this.tipo[i]!, o = this.op[i]!;
      if (tipo === TIPO.folha && densidade < 1 && (i * 0.618) % 1 > densidade) continue;
      if (!est.por(s, x) || est.pZ < 1.6) continue;
      const X = est.pX, z = est.pZ, Y = est.pY + this.rel.em(s, x);
      const f = this.lista[this.fig[i]!]!, e = this.esc[i]!;
      // fora da tela para os lados
      if (Math.abs(X) - f.l * e > z * 1.35 + 3) continue;
      luz.em(s, x, X, Y, z, 0.75);
      if (luz.n > 0.985 && tipo !== TIPO.lampada) continue;
      lote.g = z > 95 ? 0 : 0;
      lote.corte = est.pCorte;
      lote.cor = 0xffffffff;
      lote.luz = luz.cor(tipo === TIPO.folha ? 0.92 : 1);
      lote.mat = rgba(f.t / 255, tipo / 255, 0, tipo === TIPO.lampada ? luz.pal.noite : 0);
      // contra o sol a folha acende
      const lx = luz.sol[0]! * 0.7 + luz.sol[2]! * 0.7;
      lote.lado = rgba(luz.verm * 0.6, luz.azul * 0.6, tipo === TIPO.folha ? limitar(lx, 0, 1) * folhas : 0, luz.solAqui);
      lote.tinta = 0;
      if (f.l > 11 && tipo === TIPO.lampada && Math.abs(x) > 18) this.lateral(lote, est, luz, f, s, x, e, X, Y, z);
      const giro = o & 4 && balanco > 0 && z < 70 ? Math.sin(tempo * 1.7 + i) * 0.012 * balanco : 0;
      const yy = o & 8 ? Y + 5.05 : Y;
      lote.figura(f, X, yy, z, e, (o & 1) > 0, giro, est.pY);
      if (o & 2 && sombras > 0.02 && z < 130 && Math.abs(x) < 30) marcas.sombraDe(chao, est, luz, f, s, x, e, (o & 1) > 0, sombras);
    }
    this.guardas(lote, est, luz, camS, dir, alcance);
  }

  /** Lado do prédio que dá para a pista: com ele a fachada vira um volume. */
  private lateral(lote: Lote, est: Estrada, luz: Luz, f: Figura, s: number, x: number, e: number, X: number, Y: number, z: number): void {
    const sinal = x > 0 ? -1 : 1, borda = X + sinal * (sinal > 0 ? f.l - f.ax : f.ax) * e;
    const fundo = f.l * 0.62;
    const xi = x + (borda - X);
    if (!est.por(s + fundo, x) || Math.abs(xi) < 9) return;
    const X2 = est.pX + (borda - X), Y2 = est.pY + (Y - est.pY > 40 ? 0 : this.rel.em(s + fundo, x)), z2 = est.pZ, h = f.h * e;
    if ((borda < 0 && borda * z2 < X2 * z) || (borda > 0 && borda * z2 > X2 * z)) {
      const l0 = lote.luz, um = f.u0 + (f.u1 - f.u0) * 0.62;
      lote.luz = luz.cor(0.58);
      lote.quatro(z2, borda, Y, z, X2, Y2, z2, X2, Y2 + h, z2, borda, Y + h, z, f.u0, f.v1, um, f.v1, um, f.v0, f.u0, f.v0, est.pY);
      lote.luz = l0;
    }
  }

  /** Defensas e muretas: faixas em pé que acompanham a beira da estrada. */
  private guardas(lote: Lote, est: Estrada, luz: Luz, camS: number, dir: number, alcance: number): void {
    const k0 = Math.floor(camS / T);
    const nk = Math.ceil(Math.min(alcance, 260) / T);
    for (let q = 0; q <= nk; q++) {
      const i = k0 + q * dir;
      if (i < 0 || i >= this.pista.n) continue;
      const g = this.guarda[i]!;
      const tu = this.rel.tunel[i]!;
      if (!g && !tu) continue;
      const sA = dir > 0 ? i * T : (i + 1) * T, sB = dir > 0 ? (i + 1) * T : i * T;
      // corta o pedaço que passa atrás da câmera
      const sa = (sA - camS) * dir < 1.0 ? camS + dir * 1.0 : sA;
      if ((sB - camS) * dir < 1.3) continue;
      if (!est.por(sa, 0)) continue;
      const xa = est.pX, ya = est.pY, za = est.pZ;
      if (!est.por(sB, 0)) continue;
      const xb = est.pX, yb = est.pY, zb = est.pZ, co = est.pCorte;
      const ua = Math.abs((sa - sA) / T);
      for (let l = 0; l < 2; l++) {
        const sinal = l ? 1 : -1;
        const t = (g >> (l * 2)) & 3;
        if (t) {
          const f = this.figs[t === 1 ? "defensa" : "mureta"]!;
          const x = sinal * (t === 1 ? 9.42 : 9.36), h = f.h;
          luz.em((sa + sB) / 2, x, xa + x, ya, za, 0.8);
          this.tira(lote, f, luz, co, xa + x, ya, za, xb + x, yb, zb, h, ua, 0, zb, ya);
        }
        if (tu) {
          const f = this.figs["parede"]!, x = sinal * 9.2;
          luz.em((sa + sB) / 2, sinal * 9, xa + x, ya, za, 0.7);
          this.tira(lote, f, luz, co, xa + x, ya, za, xb + x, yb, zb, 5, ua, 0.1, zb, ya);
        }
      }
      if (tu) {
        const f = this.figs["teto"]!;
        luz.em((sa + sB) / 2, 0, xa, ya, za, 0.5);
        lote.g = 0;
        lote.corte = co;
        lote.cor = 0xffffffff;
        lote.luz = luz.cor(0.55);
        lote.lado = rgba(luz.verm * 0.5, luz.azul * 0.5, 0, 0);
        lote.tinta = 0;
        lote.mat = rgba(f.t / 255, TIPO.lampada / 255, 0, 1);
        const v0 = f.v1 + (f.v0 - f.v1) * ua;
        const yy = 5;
        // parte plana e as duas chanfradas
        const bandas = [-9.2, -6.2, 6.2, 9.2], alt = [yy, 6.7, 6.7, yy], us = [0, 0.18, 0.82, 1];
        for (let b = 0; b < 3; b++) {
          const x0 = bandas[b]!, x1 = bandas[b + 1]!, h0 = alt[b]!, h1 = alt[b + 1]!;
          const u0 = f.u0 + (f.u1 - f.u0) * us[b]!, u1 = f.u0 + (f.u1 - f.u0) * us[b + 1]!;
          lote.quatro(zb, xa + x0, ya + h0, za, xa + x1, ya + h1, za, xb + x1, yb + h1, zb, xb + x0, yb + h0, zb, u0, v0, u1, v0, u1, f.v0, u0, f.v0, ya);
        }
      }
    }
  }
  private tira(lote: Lote, f: Figura, luz: Luz, corte: number, xa: number, ya: number, za: number, xb: number, yb: number, zb: number, h: number, ua: number, brilho: number, ordem: number, base: number): void {
    lote.g = 0;
    lote.corte = corte;
    lote.cor = 0xffffffff;
    lote.luz = luz.cor();
    lote.lado = rgba(luz.verm, luz.azul, 0, luz.solAqui);
    lote.tinta = 0;
    lote.mat = rgba(f.t / 255, 0, 0, brilho * 0);
    const u0 = f.u0 + (f.u1 - f.u0) * ua;
    lote.quatro(ordem, xa, ya - 0.05, za, xb, yb - 0.05, zb, xb, yb + h, zb, xa, ya + h, za, u0, f.v1, f.u1, f.v1, f.u1, f.v0, u0, f.v0, base);
  }
}
export { CHAO };
