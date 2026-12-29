import { B, FUNCOES, limitar, type Evento } from "@fuga/regras";
import type { Partida } from "../jogo/partida.ts";
import { Mesa } from "./mesa.ts";
import { Motor, Sirene } from "./motor.ts";
import { Musica } from "./musica.ts";

type Tom = { f0: number; f1?: number; dur: number; vol: number; tipo?: OscillatorType; atraso?: number; corte?: number };

/** Todo o som do jogo. Nada toca antes do primeiro toque na tela, como os navegadores pedem. */
export class Som {
  private m: Mesa | null = null;
  private meu!: Motor; private outros: Motor[] = []; private sirenes: Sirene[] = [];
  private vento!: ReturnType<Mesa["ruido"]>; private pneu!: ReturnType<Mesa["ruido"]>; private piso!: ReturnType<Mesa["ruido"]>; private chuva!: ReturnType<Mesa["ruido"]>; private heli!: { g: GainNode; o: OscillatorNode };
  private musica!: Musica;
  private distAntes = new Map<number, number>();
  private ultimo = new Map<string, number>();
  private rampa = 0;
  private perigo = 0;

  /** chamado no primeiro toque ou tecla */
  acordar(): void {
    if (this.m) {
      if (this.m.ctx.state !== "running") void this.m.ctx.resume().catch(() => undefined);
      return;
    }
    try {
      const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!A) return;
      const m = (this.m = new Mesa(new A({ latencyHint: "interactive" })));
      this.meu = new Motor(m, 58, 0.36);
      this.outros = [new Motor(m, 50, 0.3), new Motor(m, 46, 0.3)];
      this.sirenes = [new Sirene(m), new Sirene(m), new Sirene(m)];
      this.vento = m.ruido("bandpass", 500, 0.5, m.efeitos);
      this.pneu = m.ruido("bandpass", 1250, 3.5, m.efeitos);
      this.piso = m.ruido("lowpass", 240, 0.7, m.efeitos);
      this.chuva = m.ruido("highpass", 3800, 0.4, m.efeitos);
      const o = m.ctx.createOscillator(), g = m.ctx.createGain(), l = m.ctx.createOscillator(), lg = m.ctx.createGain(), am = m.ctx.createGain();
      o.type = "sawtooth";
      o.frequency.value = 52;
      l.type = "square";
      l.frequency.value = 11;
      lg.gain.value = 0.5;
      am.gain.value = 0.5;
      g.gain.value = 0;
      l.connect(lg).connect(am.gain);
      const f = m.ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 420;
      o.connect(f).connect(am).connect(g).connect(m.efeitos);
      o.start();
      l.start();
      this.heli = { g, o };
      this.musica = new Musica(m);
      void m.ctx.resume().catch(() => undefined);
    } catch {
      this.m = null; // sem som: o jogo continua normalmente
    }
  }
  volumes(): void {
    this.m?.volumes();
  }
  pausar(sim: boolean): void {
    const c = this.m?.ctx;
    if (!c) return;
    void (sim ? c.suspend() : c.resume()).catch(() => undefined);
  }
  musicaMenu(): void {
    if (!this.m) return;
    this.musica.intensidade = 0;
    this.musica.tocar();
  }
  calarCarros(): void {
    if (!this.m) return;
    this.meu.calar();
    for (const o of this.outros) o.calar();
    for (const s of this.sirenes) s.calar();
    const t = this.m.ctx.currentTime;
    for (const r of [this.vento, this.pneu, this.piso, this.chuva]) r.g.gain.setTargetAtTime(0, t, 0.1);
    this.heli.g.gain.setTargetAtTime(0, t, 0.1);
    this.m.ecoEntra.gain.setTargetAtTime(0, t, 0.1);
  }

  // ---------------------------------------------------------------- contínuo
  quadro(p: Partida, dt: number, acel: number): void {
    const m = this.m;
    if (!m || dt <= 0) return;
    const t = m.ctx.currentTime, w = p.mundo, eu = p.eu;
    const parado = p.pausada || !!p.fim;
    const nitro = eu.nitroLigado > 0 || eu.tTurbo > 0 ? 1 : 0;
    const v = p.contagem > 0 ? 6 + 10 * Math.max(0, Math.sin(p.contagem * 5)) : eu.v;
    this.meu.tocar(v, eu.y > 0.1 ? 0.2 : acel, nitro, parado ? 0.25 : 1, 0, 1, dt);
    const k = eu.v / 70;
    this.vento.g.gain.setTargetAtTime(0.16 * k * k + nitro * 0.05, t, 0.1);
    this.vento.f.frequency.setTargetAtTime(350 + 900 * k, t, 0.1);
    // pneus cantando: derrapagem, freio forte e rodopio
    const desliza = eu.y > 0.05 ? 0 : eu.tRodopio > 0 ? 1 : limitar((Math.abs(eu.vx) / Math.max(4, eu.v * 0.13) - 0.75) * 1.3 + (eu.freando && eu.v > 25 ? 0.45 : 0), 0, 1);
    const molhado = w.pista.molhado(eu.s);
    this.pneu.g.gain.setTargetAtTime(desliza * 0.2 * (1 - molhado * 0.7), t, 0.04);
    this.pneu.f.frequency.setTargetAtTime(950 + 500 * k + desliza * 200, t, 0.05);
    // chão: 1 terra, 2 lama, 3 água, 4 brita/areia, 5 mato, 6 ar
    const s = eu.superficie, sf = [150, 420, 260, 1900, 900, 600, 100, 200][s] ?? 200, sv = [0.1, 0.4, 0.42, 0.34, 0.42, 0.36, 0, 0.12][s] ?? 0.1;
    this.piso.f.frequency.setTargetAtTime(sf, t, 0.04);
    this.piso.g.gain.setTargetAtTime(sv * Math.min(1, eu.v / 22), t, 0.04);
    const chove = w.pista.molhado(eu.s);
    this.chuva.g.gain.setTargetAtTime(chove * 0.055 + (chove > 0.2 ? k * 0.05 : 0), t, 0.3);
    const tunel = !!w.pista.zonaEm(eu.s, "tunel");
    m.ecoEntra.gain.setTargetAtTime(tunel ? 0.3 : 0, t, 0.12);
    m.filtro.frequency.setTargetAtTime(eu.tFio > 0 ? 900 : p.ritmo < 0.9 ? 1600 : 18000, t, 0.08);
    this.heli.g.gain.setTargetAtTime(w.heli > 0 && !tunel ? (w.heliEscondido ? 0.05 : 0.12) : 0, t, 0.3);

    // outros carros, do mais perto para o mais longe
    let iM = 0, iS = 0;
    const l = w.veiculos.filter((o) => o !== eu && o.vivo && o.ativo).sort((a, b) => Math.abs(a.s - eu.s) - Math.abs(b.s - eu.s));
    let perto = 0;
    for (const o of l) {
      const ds = o.s - eu.s, dx = o.x - eu.x, d = Math.hypot(ds, dx);
      const antes = this.distAntes.get(o.id) ?? d;
      this.distAntes.set(o.id, d);
      const aprox = limitar((antes - d) / dt, -40, 40), dop = 343 / (343 - aprox);
      const lado = dx / Math.max(4, Math.abs(ds) * 0.35 + 4);
      if (iM < this.outros.length && d < 90) this.outros[iM++]!.tocar(o.v, 0.8, o.nitroLigado > 0 || o.tTurbo > 0 ? 1 : 0, 1 / (1 + Math.pow(d / 9, 1.6)), lado, dop, dt);
      if (!o.fug) {
        perto = Math.max(perto, limitar(1 - d / 60, 0, 1));
        if (o.sirene > 0 && iS < this.sirenes.length) this.sirenes[iS++]!.tocar(d, lado, dop, dt, limitar(1 - d / 40, 0, 1));
      }
    }
    if (!eu.fug && eu.sirene > 0 && iS < this.sirenes.length) this.sirenes[iS++]!.tocar(30, 0, 1, dt, 0.4);
    for (; iM < this.outros.length; iM++) this.outros[iM]!.calar();
    for (; iS < this.sirenes.length; iS++) this.sirenes[iS]!.calar();
    // música acompanha o cerco e a distância
    const alvo = p.fim ? 0.6 : 1 + limitar(w.cerco / 45, 0, 1.6) + perto * 0.45;
    this.perigo += (alvo - this.perigo) * Math.min(1, dt * 0.8);
    this.musica.intensidade = this.perigo;
    this.musica.tocar();
    // cerco alto: batimento de alerta, cada vez mais rápido
    if (w.cerco > B.cerco.alerta1 && !p.fim) {
      this.rampa -= dt;
      if (this.rampa <= 0) {
        this.rampa = 1.1 - w.cerco / 130;
        this.tom({ f0: w.cerco > B.cerco.alerta2 ? 880 : 660, dur: 0.09, vol: 0.12, tipo: "square", corte: 2200 });
      }
    }
  }

  // ---------------------------------------------------------------- sons curtos
  private tom(o: Tom, lado = 0): void {
    const m = this.m;
    if (!m) return;
    const c = m.ctx, t = c.currentTime + (o.atraso ?? 0), s = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    s.type = o.tipo ?? "sine";
    s.frequency.setValueAtTime(o.f0, t);
    if (o.f1) s.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
    f.type = "lowpass";
    f.frequency.value = o.corte ?? 9000;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0006, t + o.dur);
    s.connect(f).connect(g);
    this.ligar(g, lado);
    s.start(t);
    s.stop(t + o.dur + 0.03);
  }
  private ligar(n: AudioNode, lado: number): void {
    const m = this.m!;
    if (Math.abs(lado) > 0.05 && m.ctx.createStereoPanner) {
      const p = m.ctx.createStereoPanner();
      p.pan.value = limitar(lado, -1, 1);
      n.connect(p).connect(m.efeitos);
    } else n.connect(m.efeitos);
  }
  private sopro(tipo: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, q = 0.8, lado = 0, atraso = 0): void {
    const m = this.m;
    if (!m) return;
    const c = m.ctx, t = c.currentTime + atraso, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = m.chiado;
    f.type = tipo;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    s.connect(f).connect(g);
    this.ligar(g, lado);
    s.start(t, Math.random(), dur + 0.05);
  }
  private metal(vol: number, lado: number, base = 210): void {
    for (const [r, d] of [[1, 0.5], [2.76, 0.34], [5.4, 0.22], [8.93, 0.14]] as const) this.tom({ f0: base * r * (0.96 + Math.random() * 0.08), dur: d, vol: (vol * 0.3) / Math.sqrt(r), tipo: "triangle" }, lado);
  }
  private vidro(vol: number, lado: number): void {
    for (let i = 0; i < 7; i++) this.tom({ f0: 2600 + Math.random() * 4200, dur: 0.08 + Math.random() * 0.16, vol: vol * 0.09, atraso: 0.02 + Math.random() * 0.22 }, lado);
  }
  private baque(vol: number, lado: number, f = 120): void {
    this.tom({ f0: f, f1: 38, dur: 0.24, vol: vol * 0.7 }, lado);
    this.sopro("lowpass", 1700, 180, 0.2, vol * 0.5, 0.7, lado);
  }
  clique(t: "passa" | "ok" | "volta"): void {
    if (t === "passa") this.tom({ f0: 520, dur: 0.05, vol: 0.09, tipo: "triangle" });
    else if (t === "ok") {
      this.tom({ f0: 520, dur: 0.07, vol: 0.12, tipo: "triangle" });
      this.tom({ f0: 780, dur: 0.11, vol: 0.12, tipo: "triangle", atraso: 0.055 });
    } else this.tom({ f0: 440, f1: 330, dur: 0.1, vol: 0.12, tipo: "triangle" });
  }
  contagem(n: number): void {
    this.tom({ f0: n > 0 ? 440 : 880, dur: n > 0 ? 0.16 : 0.5, vol: 0.24, tipo: "square", corte: 2600 });
  }
  /** só bipes: nenhuma voz imita um rádio de verdade */
  radio(): void {
    this.sopro("bandpass", 1800, 1800, 0.07, 0.12, 3);
    this.tom({ f0: 1250, dur: 0.06, vol: 0.09, tipo: "square", atraso: 0.07, corte: 3000 });
    this.tom({ f0: 1600, dur: 0.08, vol: 0.09, tipo: "square", atraso: 0.15, corte: 3000 });
    this.sopro("bandpass", 1800, 1500, 0.09, 0.1, 3, 0, 0.26);
  }

  evento(e: Evento, p: Partida): void {
    if (!this.m) return;
    const eu = p.eu, meu = e.v === eu.id, d = Math.hypot(e.s - eu.s, e.x - eu.x), lado = limitar((e.x - eu.x) / 6, -1, 1) * (meu ? 0 : 1);
    if (!meu && d > 120) return;
    const f = meu ? 1 : 1 / (1 + d / 14);
    // o mesmo som não repete colado
    const agora = this.m.ctx.currentTime, k = e.t + (meu ? "m" : "o");
    if (agora - (this.ultimo.get(k) ?? -9) < (e.t === "raspar" ? 0.16 : 0.05)) return;
    this.ultimo.set(k, agora);
    switch (e.t) {
      case "batida": { const q = limitar(Math.abs(e.b) / 12, 0.25, 1) * f; this.baque(q, lado); this.metal(q, lado); break; }
      case "transito": this.baque(f, lado, 95); this.metal(f, lado, 160); this.vidro(f, lado); break;
      case "raspar": this.sopro("bandpass", 2600, 1500, 0.2, 0.3 * f, 5, limitar(e.a, -1, 1) * 0.7); break;
      case "bloqueio": this.baque(f, lado, 80); this.metal(f, lado, 130); this.vidro(f, lado); break;
      case "barreira": this.baque(f, lado, 70); this.sopro("lowpass", 900, 90, 0.4, 0.4 * f); break;
      case "cavalete": this.baque(0.6 * f, lado, 220); this.tom({ f0: 310, f1: 180, dur: 0.16, vol: 0.2 * f, tipo: "triangle" }, lado); break;
      case "cone": this.tom({ f0: 260, f1: 120, dur: 0.12, vol: 0.3 * f, tipo: "triangle" }, lado); break;
      case "tronco": this.baque(f, lado, 100); this.tom({ f0: 190, f1: 90, dur: 0.2, vol: 0.3 * f, tipo: "square", corte: 700 }, lado); break;
      case "pedra": this.baque(f, lado, 90); this.sopro("bandpass", 1500, 500, 0.2, 0.4 * f, 1.5, lado); break;
      case "pedraCaindo": this.sopro("lowpass", 260, 90, 1.1, 0.5 * f, 0.8, lado); break;
      case "caixa": this.sopro("bandpass", 700, 260, 0.16, 0.6 * f, 1.2, lado); this.tom({ f0: 170, f1: 90, dur: 0.12, vol: 0.3 * f }, lado); break;
      case "galhos": this.sopro("highpass", 2200, 3600, 0.3, 0.3 * f, 0.7, lado); break;
      case "lama": this.sopro("lowpass", 700, 160, 0.4, 0.55 * f, 1.6, lado); this.tom({ f0: 130, f1: 60, dur: 0.22, vol: 0.25 * f }, lado); break;
      case "poca": this.sopro("bandpass", 2600, 800, 0.5, 0.5 * f, 0.7, lado); break;
      case "oleo": this.sopro("bandpass", 900, 1900, 0.4, 0.28 * f, 5, lado); break;
      case "areia": this.sopro("bandpass", 3200, 1400, 0.4, 0.34 * f, 0.9, lado); break;
      case "buraco": this.baque(0.8 * f, lado, 85); break;
      case "salto": this.sopro("bandpass", 500, 1400, 0.4, 0.2 * f, 1); break;
      case "pouso": this.baque(limitar(e.a / 50, 0.3, 1) * f, lado, 75); break;
      case "fio": for (let i = 0; i < 6; i++) this.sopro("bandpass", 4200, 2600, 0.05, 0.4 * f, 3, lado, i * 0.055 + Math.random() * 0.02); this.tom({ f0: 100, dur: 0.4, vol: 0.2 * f, tipo: "sawtooth", corte: 1500 }, lado); break;
      case "pregos": for (let i = 0; i < 4; i++) this.tom({ f0: 3600 + i * 420, dur: 0.05, vol: 0.12 * f, atraso: i * 0.03 }, lado); this.sopro("highpass", 5200, 1600, 0.9, 0.35 * f, 0.7, lado, 0.05); break;
      case "quase": if (meu) this.sopro("bandpass", 700, 2400, 0.22, 0.34, 1.4); break;
      case "vacuo": if (meu) this.tom({ f0: 330, f1: 660, dur: 0.24, vol: 0.13, tipo: "triangle" }); break;
      case "nitro": this.sopro("bandpass", 500, 3200, 0.5, 0.42 * f, 0.9, lado); this.tom({ f0: 90, f1: 210, dur: 0.4, vol: 0.25 * f, tipo: "sawtooth", corte: 900 }, lado); break;
      case "ficha": if (meu) { this.tom({ f0: 988, dur: 0.07, vol: 0.12, tipo: "triangle" }); this.tom({ f0: 1319, dur: 0.12, vol: 0.12, tipo: "triangle", atraso: 0.05 }); } break;
      case "item": if (meu) [523, 659, 784].forEach((h, i) => this.tom({ f0: h, dur: 0.13, vol: 0.14, tipo: "triangle", atraso: i * 0.055 })); break;
      case "usou": this.usou(e.a, f, lado); break;
      case "func": this.funcao(e.a, f, lado, meu); break;
      case "avisoFunc": if (meu) { this.tom({ f0: 740, dur: 0.1, vol: 0.2, tipo: "square", corte: 2600 }); this.tom({ f0: 740, dur: 0.1, vol: 0.2, tipo: "square", atraso: 0.15, corte: 2600 }); } break;
      case "acertou": if (meu) [392, 523, 784].forEach((h, i) => this.tom({ f0: h, dur: 0.14, vol: 0.15, tipo: "square", corte: 2400, atraso: i * 0.06 })); break;
      case "escapou": if (meu) [784, 1047].forEach((h, i) => this.tom({ f0: h, dur: 0.12, vol: 0.13, tipo: "triangle", atraso: i * 0.07 })); break;
      case "oficina": case "reparou": if (meu) { for (let i = 0; i < 3; i++) this.sopro("bandpass", 2400, 2400, 0.06, 0.24, 6, 0, i * 0.09); this.tom({ f0: 523, f1: 1047, dur: 0.35, vol: 0.12, tipo: "triangle", atraso: 0.2 }); } break;
      case "escudo": this.tom({ f0: 420, f1: 840, dur: 0.22, vol: 0.24 * f, tipo: "triangle" }, lado); this.metal(0.35 * f, lado, 520); break;
      case "rodopio": this.sopro("bandpass", 1700, 900, 0.8, 0.4 * f, 5, lado); break;
      case "destruido": this.baque(f, lado, 60); this.sopro("lowpass", 1400, 60, 1.1, 0.7 * f, 0.7, lado); this.vidro(f, lado); break;
      case "voltou": if (meu) [440, 660].forEach((h, i) => this.tom({ f0: h, dur: 0.14, vol: 0.13, atraso: i * 0.09 })); break;
      case "itemApagado": this.tom({ f0: 900, f1: 240, dur: 0.3, vol: 0.18, tipo: "square", corte: 2000 }); break;
      case "negado": if (meu) this.tom({ f0: 190, dur: 0.12, vol: 0.16, tipo: "square", corte: 900 }); break;
      default: break;
    }
  }
  /** cada item tem o seu som */
  private usou(i: number, f: number, l: number): void {
    switch (i) {
      case 1: case 11: this.sopro("highpass", 900, 5200, 0.5, 0.3 * f, 0.7, l); break;
      case 2: this.metal(0.5 * f, l, 340); this.tom({ f0: 220, f1: 440, dur: 0.35, vol: 0.2 * f, tipo: "triangle" }, l); break;
      case 3: for (let k = 0; k < 4; k++) this.sopro("bandpass", 1900 + k * 200, 1800, 0.05, 0.3 * f, 6, l, k * 0.08); break;
      case 4: this.sopro("lowpass", 2600, 300, 1.2, 0.5 * f, 0.6, l); break;
      case 5: this.tom({ f0: 260, f1: 70, dur: 0.35, vol: 0.3 * f }, l); this.sopro("lowpass", 800, 200, 0.4, 0.4 * f, 2, l); break;
      case 6: this.tom({ f0: 1600, f1: 60, dur: 0.55, vol: 0.3 * f, tipo: "sawtooth", corte: 3200 }, l); break;
      case 7: this.tom({ f0: 140, f1: 420, dur: 0.6, vol: 0.2 * f, tipo: "triangle" }, l); this.tom({ f0: 147, f1: 437, dur: 0.6, vol: 0.2 * f, tipo: "triangle" }, l); break;
      case 8: this.sopro("bandpass", 260, 700, 0.5, 0.5 * f, 1.4, l); break;
      case 9: for (let k = 0; k < 6; k++) this.tom({ f0: 700 + Math.random() * 1600, dur: 0.04, vol: 0.12 * f, tipo: "square", atraso: k * 0.05, corte: 3000 }, l); break;
      case 10: this.tom({ f0: 520, dur: 0.12, vol: 0.18 * f }, l); this.tom({ f0: 520, dur: 0.12, vol: 0.1 * f, atraso: 0.16 }, -l || 0.6); break;
      case 12: this.tom({ f0: 880, f1: 220, dur: 0.8, vol: 0.2 * f, tipo: "sine" }, l); break;
      default: break;
    }
  }
  /** cada função da polícia também */
  private funcao(i: number, f: number, l: number, meu: boolean): void {
    if (meu && FUNCOES[i] !== "turbo") this.radio();
    switch (FUNCOES[i]) {
      case "turbo": this.sopro("bandpass", 400, 3600, 0.7, 0.45 * f, 0.9, l); break;
      case "toque": this.tom({ f0: 300, f1: 600, dur: 0.18, vol: 0.2 * f, tipo: "square", corte: 1600 }, l); break;
      case "pregos": for (let k = 0; k < 8; k++) this.tom({ f0: 2500 + Math.random() * 2200, dur: 0.04, vol: 0.09 * f, atraso: 0.2 + k * 0.035 }, l); break;
      case "bloqueio": this.sopro("bandpass", 1500, 900, 0.5, 0.35 * f, 5, l, 0.2); break;
      case "helicoptero": this.sopro("lowpass", 200, 500, 0.8, 0.4 * f, 1, l); break;
      case "drone": this.tom({ f0: 420, f1: 980, dur: 0.6, vol: 0.12 * f, tipo: "sawtooth", corte: 2400 }, l); break;
      case "pulso": this.tom({ f0: 300, f1: 2200, dur: 0.6, vol: 0.18 * f, tipo: "sawtooth", corte: 3600 }, l); break;
      case "gancho": this.sopro("bandpass", 3000, 1200, 0.3, 0.3 * f, 3, l); this.metal(0.5 * f, l, 300); break;
      case "reforco": this.tom({ f0: 620, dur: 0.12, vol: 0.15, tipo: "square", corte: 2000, atraso: 0.3 }); this.tom({ f0: 820, dur: 0.18, vol: 0.15, tipo: "square", corte: 2000, atraso: 0.45 }); break;
      case "barreiraMovel": this.baque(0.4 * f, l, 160); break;
      case "semaforo": this.tom({ f0: 700, dur: 0.1, vol: 0.14 }); this.tom({ f0: 700, dur: 0.1, vol: 0.14, atraso: 0.2 }); break;
      case "blindagem": this.metal(0.6 * f, l, 260); break;
      default: break;
    }
  }
  fim(venceu: boolean): void {
    (venceu ? [523, 659, 784, 1047] : [440, 392, 330, 262]).forEach((h, i) => this.tom({ f0: h, dur: i === 3 ? 0.9 : 0.24, vol: 0.2, tipo: "triangle", atraso: i * 0.16 }));
  }
}
