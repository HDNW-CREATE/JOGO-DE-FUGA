import type { Mesa } from "./mesa.ts";

/** Motor contínuo: três osciladores presos à rotação, distorção pela carga e um chiado de admissão. */
export class Motor {
  private o: OscillatorNode[] = [];
  private lp: BiquadFilterNode; private g: GainNode; private ad: { g: GainNode; f: BiquadFilterNode }; private pan: StereoPannerNode | null; private trem: GainNode; private lfo: OscillatorNode;
  private marcha = 0; private rot = 0.2; private troca = 0;
  constructor(private m: Mesa, private grave: number, private volume: number) {
    const c = m.ctx;
    this.g = c.createGain();
    this.g.gain.value = 0;
    this.lp = c.createBiquadFilter();
    this.lp.type = "lowpass";
    this.lp.frequency.value = 600;
    this.lp.Q.value = 1.1;
    const dist = c.createWaveShaper(), curva = new Float32Array(257);
    for (let i = 0; i < 257; i++) curva[i] = Math.tanh(((i - 128) / 128) * 2.6);
    dist.curve = curva;
    // pulsação de cada explosão do motor
    this.trem = c.createGain();
    this.trem.gain.value = 0.72;
    this.lfo = c.createOscillator();
    const lg = c.createGain();
    lg.gain.value = 0.28;
    this.lfo.connect(lg).connect(this.trem.gain);
    this.lfo.start();
    const real = new Float32Array([0, 0.9, 0.55, 0.62, 0.3, 0.34, 0.16, 0.2, 0.08, 0.1]), imag = new Float32Array(10);
    const onda = c.createPeriodicWave(real, imag);
    const ganhos = [0.55, 0.34, 0.24];
    for (let i = 0; i < 3; i++) {
      const o = c.createOscillator(), g = c.createGain();
      if (i === 2) o.type = "sawtooth";
      else o.setPeriodicWave(onda);
      o.detune.value = [0, 9, -7][i]!;
      g.gain.value = ganhos[i]!;
      o.connect(g).connect(this.trem);
      o.start();
      this.o.push(o);
    }
    this.pan = c.createStereoPanner ? c.createStereoPanner() : null;
    this.trem.connect(dist).connect(this.lp).connect(this.g);
    if (this.pan) this.g.connect(this.pan).connect(m.efeitos);
    else this.g.connect(m.efeitos);
    this.ad = m.ruido("bandpass", 900, 0.8, this.g);
  }
  /** v em m/s, carga 0..1, reforço 0..1 (nitro), vol 0..1, lado -1..1, dop = efeito da distância mudando */
  tocar(v: number, carga: number, reforco: number, vol: number, lado: number, dop: number, dt: number): void {
    const t = this.m.ctx.currentTime;
    // câmbio de 6 marchas
    const LIM = [0, 13, 22, 32, 43, 55, 95];
    while (this.marcha < 5 && v > LIM[this.marcha + 1]!) { this.marcha++; this.troca = 0.16; }
    while (this.marcha > 0 && v < LIM[this.marcha]! - 2.5) this.marcha--;
    this.troca = Math.max(0, this.troca - dt);
    const a = this.marcha === 0 ? -4 : LIM[this.marcha]! * 0.55, alvo = Math.min(1.08, 0.24 + 0.76 * Math.max(0, (v - a) / (LIM[this.marcha + 1]! - a))) + reforco * 0.08;
    this.rot += (alvo - this.rot) * Math.min(1, dt * (this.troca > 0 ? 9 : 14));
    const hz = this.grave * (0.5 + this.rot * 2.2) * dop, c = this.troca > 0 ? 0.25 : carga;
    this.o[0]!.frequency.setTargetAtTime(hz, t, 0.03);
    this.o[1]!.frequency.setTargetAtTime(hz * 1.5, t, 0.03);
    this.o[2]!.frequency.setTargetAtTime(hz * 0.5, t, 0.03);
    this.lfo.frequency.setTargetAtTime(hz * 0.5, t, 0.03);
    this.lp.frequency.setTargetAtTime(260 + this.rot * 900 + c * 1700 * (0.4 + this.rot) + reforco * 1400, t, 0.05);
    this.ad.f.frequency.setTargetAtTime(500 + this.rot * 1900, t, 0.05);
    this.ad.g.gain.setTargetAtTime(0.05 + c * 0.16 + reforco * 0.25, t, 0.05);
    this.g.gain.setTargetAtTime(this.volume * vol * (0.45 + c * 0.4 + reforco * 0.2), t, 0.06);
    this.pan?.pan.setTargetAtTime(Math.max(-1, Math.min(1, lado)), t, 0.06);
  }
  calar(): void {
    this.g.gain.setTargetAtTime(0, this.m.ctx.currentTime, 0.08);
  }
}

/** Sirene de uma viatura: distância pelo volume e pelo abafado, lado pelo estéreo, aproximação pelo tom. */
export class Sirene {
  private o: OscillatorNode; private o2: OscillatorNode; private g: GainNode; private lp: BiquadFilterNode; private pan: StereoPannerNode | null;
  private fase = Math.random() * 4;
  constructor(private m: Mesa) {
    const c = m.ctx;
    this.o = c.createOscillator();
    this.o2 = c.createOscillator();
    this.o.type = "triangle";
    this.o2.type = "square";
    const g2 = c.createGain();
    g2.gain.value = 0.14;
    this.g = c.createGain();
    this.g.gain.value = 0;
    this.lp = c.createBiquadFilter();
    this.lp.type = "lowpass";
    this.pan = c.createStereoPanner ? c.createStereoPanner() : null;
    this.o.connect(this.lp);
    this.o2.connect(g2).connect(this.lp);
    this.lp.connect(this.g);
    if (this.pan) this.g.connect(this.pan).connect(m.sirene);
    else this.g.connect(m.sirene);
    this.o.start();
    this.o2.start();
  }
  tocar(dist: number, lado: number, dop: number, dt: number, perto: number): void {
    const t = this.m.ctx.currentTime;
    this.fase += dt * (0.32 + perto * 0.5);
    const p = this.fase % 1, onda = p < 0.5 ? p * 2 : 2 - p * 2; // sobe e desce, sem imitar nenhuma sirene de verdade
    const hz = (560 + 520 * onda * onda) * dop;
    this.o.frequency.setTargetAtTime(hz, t, 0.02);
    this.o2.frequency.setTargetAtTime(hz * 0.5, t, 0.02);
    const v = 0.34 / (1 + Math.pow(dist / 26, 1.5));
    this.g.gain.setTargetAtTime(dist > 260 ? 0 : v, t, 0.08);
    this.lp.frequency.setTargetAtTime(700 + 5200 / (1 + dist / 30), t, 0.08);
    this.pan?.pan.setTargetAtTime(Math.max(-0.9, Math.min(0.9, lado)), t, 0.08);
  }
  calar(): void {
    this.g.gain.setTargetAtTime(0, this.m.ctx.currentTime, 0.12);
  }
}
