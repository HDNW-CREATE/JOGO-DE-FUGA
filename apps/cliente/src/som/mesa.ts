import { prefs } from "../guardar.ts";

/** Mesa de som: volumes separados de música, efeitos e sirene, com um limitador no fim. */
export class Mesa {
  readonly ctx: AudioContext;
  readonly geral: GainNode; readonly musica: GainNode; readonly efeitos: GainNode; readonly sirene: GainNode;
  readonly eco: ConvolverNode; readonly ecoEntra: GainNode;
  readonly chiado: AudioBuffer;
  /** tudo que é efeito passa por aqui e fica abafado no túnel ou com o painel queimado */
  readonly filtro: BiquadFilterNode;
  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -12;
    lim.ratio.value = 9;
    lim.attack.value = 0.003;
    lim.release.value = 0.18;
    this.geral = ctx.createGain();
    this.geral.connect(lim).connect(ctx.destination);
    this.musica = ctx.createGain();
    this.efeitos = ctx.createGain();
    this.sirene = ctx.createGain();
    this.filtro = ctx.createBiquadFilter();
    this.filtro.type = "lowpass";
    this.filtro.frequency.value = 18000;
    this.musica.connect(this.geral);
    this.efeitos.connect(this.filtro).connect(this.geral);
    this.sirene.connect(this.geral);
    // ruído pronto, usado por vento, pneus, batidas e bateria
    const n = ctx.sampleRate * 2;
    this.chiado = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = this.chiado.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // eco do túnel
    this.eco = ctx.createConvolver();
    const m = Math.floor(ctx.sampleRate * 1.6), r = ctx.createBuffer(2, m, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const q = r.getChannelData(c);
      for (let i = 0; i < m; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / m, 3.2);
    }
    this.eco.buffer = r;
    this.ecoEntra = ctx.createGain();
    this.ecoEntra.gain.value = 0;
    this.efeitos.connect(this.ecoEntra);
    this.sirene.connect(this.ecoEntra);
    this.ecoEntra.connect(this.eco).connect(this.geral);
    this.volumes();
  }
  volumes(): void {
    const t = this.ctx.currentTime, v = (g: GainNode, x: number): void => { g.gain.setTargetAtTime(x * x, t, 0.05); };
    v(this.geral, prefs.volGeral);
    v(this.musica, prefs.volMusica);
    v(this.efeitos, prefs.volEfeitos);
    v(this.sirene, prefs.volSirene);
  }
  ruido(tipo: BiquadFilterType, freq: number, q: number, para: AudioNode): { g: GainNode; f: BiquadFilterNode; s: AudioBufferSourceNode } {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.chiado;
    s.loop = true;
    f.type = tipo;
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.value = 0;
    s.connect(f).connect(g).connect(para);
    s.start(0, Math.random() * 1.9);
    return { g, f, s };
  }
}
