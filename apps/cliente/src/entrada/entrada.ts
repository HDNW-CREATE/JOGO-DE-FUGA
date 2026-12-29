import { B, limitar, type Comando, type Mundo, type Veiculo } from "@fuga/regras";
import { prefs } from "../guardar.ts";
import { Controle } from "./controle.ts";
import { Inclinacao } from "./inclinacao.ts";
import { Teclado } from "./teclado.ts";

export type Aparelho = "teclado" | "controle" | "toque";

/** O que os dedos estão fazendo. Quem preenche é o painel do celular. */
export class Toque {
  volante = 0;
  dirigindo = false;
  nitro = false;
  freio = false;
  tras = false;
  /** botão de item ou função confirmado neste quadro */
  usar = -1;
  /** botão que está sendo segurado para mostrar a mira */
  mirando = -1;
  sirene = false;
  holofote = false;
  mensagem = false;
  pausa = false;
  soltar(): void {
    this.volante = 0;
    this.dirigindo = this.nitro = this.freio = this.tras = this.sirene = this.holofote = this.mensagem = this.pausa = false;
    this.usar = this.mirando = -1;
  }
}

/** Junta teclado, controle e toque em um único comando. */
export class Entrada {
  readonly teclado = new Teclado(() => prefs.teclas);
  readonly controle = new Controle();
  readonly toque = new Toque();
  readonly inclinacao = new Inclinacao();
  aparelho: Aparelho = "teclado";
  aoTrocar: (a: Aparelho) => void = () => undefined;
  sirene = true;
  holofote = false;
  olharTras = false;
  pediuPausa = false;
  pediuMensagem = false;
  mirando = -1;
  private volante = 0;

  constructor() {
    this.teclado.aoUsar = () => this.trocar("teclado");
    this.controle.aoUsar = () => this.trocar("controle");
    addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch") this.trocar("toque");
    }, { capture: true, passive: true });
  }
  private trocar(a: Aparelho): void {
    if (a === this.aparelho) return;
    this.aparelho = a;
    this.aoTrocar(a);
  }
  comecar(): void {
    this.teclado.soltar();
    this.toque.soltar();
    this.volante = 0;
    this.sirene = true;
    this.holofote = false;
    this.olharTras = false;
    this.mirando = -1;
  }

  /** Lê tudo e escreve em `c`. Chamado uma vez por quadro. */
  ler(c: Comando, dt: number, m: Mundo, eu: Veiculo, celular: boolean): void {
    const t = this.teclado, g = this.controle, q = this.toque;
    let alvo = (t.aperta("direita") ? 1 : 0) - (t.aperta("esquerda") ? 1 : 0);
    // teclado: o volante enche rápido, mas não de uma vez, para dar ajuste fino
    if (alvo !== 0 || !q.dirigindo) {
      const v = alvo === 0 ? 12 : Math.sign(alvo) !== Math.sign(this.volante) ? 14 : 7.5;
      this.volante += limitar(alvo - this.volante, -v * dt, v * dt);
    }
    let vol = this.volante;
    if (Math.abs(g.volante) > Math.abs(vol)) vol = g.volante;
    if (celular && this.inclinacao.ativa && prefs.direcao === "inclinacao") {
      const i = this.inclinacao.volante(prefs.zeroInclinacao, prefs.sensInclinacao);
      if (Math.abs(i) > Math.abs(vol)) vol = i;
    }
    if (q.dirigindo) vol = q.volante;
    alvo = vol;
    if (celular && prefs.ajuda && Math.abs(vol) < 0.22 && eu.v > 12) vol += this.ajuda(m, eu) * (1 - Math.abs(vol) / 0.22);
    c.volante = limitar(vol, -1, 1);

    const freio = Math.max(t.aperta("frear") ? 1 : 0, g.freio, q.freio ? 1 : 0);
    const auto = celular || prefs.autoAcelerarPC;
    const acel = Math.max(t.aperta("acelerar") ? 1 : 0, g.acel, auto && freio < 0.1 ? 1 : 0);
    c.freio = freio;
    c.acel = freio > 0.1 ? 0 : acel;
    // no celular, freio com volante todo virado puxa o freio de mão
    c.mao = t.aperta("mao") || g.aperta("mao") || (q.freio && Math.abs(q.volante) > 0.85);
    c.nitro = t.aperta("nitro") || g.aperta("nitro") || q.nitro;
    c.usar = -1;
    const n = eu.fug ? 3 : 4;
    this.mirando = q.mirando;
    for (let i = 0; i < n; i++) {
      const a = (["uso1", "uso2", "uso3", "uso4"] as const)[i]!;
      if (t.desceu(a) || g.desceu(a)) c.usar = i;
    }
    if (!eu.fug && g.desceu("nitro") && c.usar < 0) c.usar = 0;
    if (q.usar >= 0) c.usar = q.usar;
    q.usar = -1;
    if (t.desceu("sirene") || g.desceu("sirene") || q.sirene) this.sirene = !this.sirene;
    if (t.desceu("holofote") || g.desceu("holofote") || q.holofote) this.holofote = !this.holofote;
    c.sirene = this.sirene;
    c.holofote = this.holofote;
    this.olharTras = t.aperta("tras") || g.aperta("tras") || q.tras;
    this.pediuPausa = t.desceu("pausa") || g.desceu("pausa") || q.pausa;
    this.pediuMensagem = !eu.fug && (t.desceu("mensagem") || g.desceu("mensagem") || q.mensagem);
    q.sirene = q.holofote = q.mensagem = q.pausa = false;
    t.fimDoQuadro();
  }
  /** Ajuda leve: segura o carro na curva e puxa de volta para o meio da faixa. */
  private ajuda(m: Mundo, eu: Veiculo): number {
    const k = m.pista.curvaEm(eu.s + eu.v * 0.12);
    const deriva = (B.carro.derivaCurva * eu.v * eu.v * k) / eu.dados.lateral;
    const faixa = Math.max(-5.25, Math.min(5.25, Math.round((eu.x - 1.75) / 3.5) * 3.5 + 1.75));
    return limitar(deriva * 0.85, -0.5, 0.5) + limitar((faixa - eu.x) * 0.16 - eu.vx * 0.03, -0.16, 0.16);
  }
  vibrar(forca: number, ms: number): void {
    if (!prefs.vibrar) return;
    if (this.aparelho === "controle") this.controle.vibrar(forca, ms);
    else if (this.aparelho === "toque") {
      try { navigator.vibrate?.(Math.round(ms * Math.min(1, forca + 0.2))); } catch { /* aparelho sem vibração */ }
    }
  }
}
