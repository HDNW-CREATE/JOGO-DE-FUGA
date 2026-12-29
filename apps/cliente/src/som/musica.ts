import type { Mesa } from "./mesa.ts";

/**
 * Trilha original criada na hora. Quatro compassos em lá menor que giram, com camadas:
 * baixo sempre; bateria a partir da corrida; arpejo e segunda voz entram conforme o cerco aperta.
 */
const ACORDES = [[45, 52, 57, 60], [41, 48, 57, 60], [48, 55, 60, 64], [43, 50, 59, 62], [45, 52, 57, 60], [38, 50, 57, 65], [40, 52, 56, 59], [40, 47, 56, 62]];
const BAIXO = [0, -1, 0, 0, -1, 0, 12, -1, 0, -1, 0, 7, -1, 0, 10, 12];
const TEMA = [69, -1, 72, -1, 76, -1, 74, 72, -1, 69, -1, 67, 69, -1, -1, -1];
const TEMA2 = [81, -1, 79, 76, -1, 74, -1, 76, -1, 72, -1, 74, 71, -1, 68, -1];
const hz = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

export class Musica {
  private saida: GainNode; private ligada = false; private prox = 0; private passo = 0; private relogio = 0;
  /** 0 = menu, 1 = corrida calma, 2 = perigo, 3 = quase capturado */
  intensidade = 0;
  constructor(private m: Mesa) {
    this.saida = m.ctx.createGain();
    this.saida.gain.value = 0;
    this.saida.connect(m.musica);
  }
  tocar(): void {
    if (this.ligada) return;
    this.ligada = true;
    this.prox = this.m.ctx.currentTime + 0.1;
    this.saida.gain.setTargetAtTime(0.5, this.m.ctx.currentTime, 0.6);
    this.relogio = window.setInterval(() => this.agendar(), 60);
  }
  parar(): void {
    if (!this.ligada) return;
    this.ligada = false;
    clearInterval(this.relogio);
    this.saida.gain.setTargetAtTime(0, this.m.ctx.currentTime, 0.25);
  }
  private agendar(): void {
    const c = this.m.ctx;
    if (c.state !== "running") return;
    if (this.prox < c.currentTime - 0.3) this.prox = c.currentTime + 0.05;
    while (this.prox < c.currentTime + 0.22) {
      this.nota(this.prox, this.passo++);
      this.prox += 60 / (this.intensidade < 0.5 ? 96 : 124 + this.intensidade * 5) / 4;
    }
  }
  private voz(t: number, n: number, dur: number, vol: number, tipo: OscillatorType, corte: number, desafina = 0): void {
    const c = this.m.ctx, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = tipo;
    o.frequency.value = hz(n);
    o.detune.value = desafina;
    f.type = "lowpass";
    f.frequency.setValueAtTime(corte, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(120, corte * 0.35), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(f).connect(g).connect(this.saida);
    o.start(t);
    o.stop(t + dur + 0.03);
  }
  private batida(t: number, freq: number, dur: number, vol: number, tipo: BiquadFilterType): void {
    const c = this.m.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.m.chiado;
    f.type = tipo;
    f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f).connect(g).connect(this.saida);
    s.start(t, Math.random() * 1.5, dur + 0.05);
  }
  private bumbo(t: number, vol: number): void {
    const c = this.m.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g).connect(this.saida);
    o.start(t);
    o.stop(t + 0.25);
  }
  private nota(t: number, p: number): void {
    const i = this.intensidade, q = p % 16, a = ACORDES[Math.floor(p / 16) % ACORDES.length]!;
    if (i < 0.5) {
      // menu: acordes largos e um violão imaginário
      if (q === 0) for (const n of a.slice(1)) this.voz(t, n, 2.3, 0.07, "triangle", 900);
      if (q % 2 === 0) this.voz(t, a[[1, 2, 3, 2, 1, 3, 2, 3][q / 2]!]! + 12, 0.5, 0.07, "triangle", 2200);
      if (q === 0 || q === 10) this.voz(t, a[0]!, 0.7, 0.2, "sawtooth", 320);
      return;
    }
    const b = BAIXO[q]!;
    if (b >= 0) this.voz(t, a[0]! - (a[0]! > 44 ? 12 : 0) + b, 0.17, 0.25, "sawtooth", 420 + i * 260);
    if (q % 4 === 0) this.bumbo(t, 0.55);
    if (q === 4 || q === 12) this.batida(t, 1500, 0.14, 0.24, "highpass");
    if (q % 2 === 0 || i > 1.8) this.batida(t, 7500, 0.035, q % 4 === 2 ? 0.12 : 0.06, "highpass");
    if (q === 0) for (const n of a.slice(1)) this.voz(t, n, 1.5, 0.045, "sawtooth", 700 + i * 300, 6);
    if (i > 1.2) this.voz(t, a[1 + (p % 3)]! + 12, 0.11, 0.07, "square", 1500 + i * 500);
    const tema = Math.floor(p / 64) % 2 ? TEMA2 : TEMA, m = tema[q]!;
    if (m >= 0 && Math.floor(p / 32) % 2 === 1) this.voz(t, m, 0.26, 0.09, "square", 2400, 5);
    if (i > 2.3 && q % 4 === 2) this.bumbo(t, 0.32);
    if (i > 2.3 && q % 8 === 6) this.voz(t, 88, 0.09, 0.05, "square", 4000);
  }
}
