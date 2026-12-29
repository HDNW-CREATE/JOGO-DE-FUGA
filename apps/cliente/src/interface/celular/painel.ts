import { FUNCOES } from "@fuga/regras";
import type { Entrada } from "../../entrada/entrada.ts";
import type { Partida } from "../../jogo/partida.ts";
import { prefs } from "../../guardar.ts";
import { T } from "../../textos/texto.ts";
import { Campo, Liga, Prop, h, ic } from "../dom.ts";
import { Painel, Vaga } from "../painel.ts";
import { escalaBotoes, lugar, type IdBotao } from "./botoes.ts";

/** funções que caem num lugar da pista: segurar mostra onde, soltar confirma */
const COM_MIRA = new Set(["pregos", "bloqueio", "barreiraMovel", "pulso"]);

interface Bt { id: IdBotao; el: HTMLElement; aperta: () => void; solta: (dentro: boolean) => void }

/** Painel do celular: polegar esquerdo vira, polegar direito usa nitro, freio e itens. Vários toques ao mesmo tempo. */
export class PainelCelular extends Painel {
  protected override vaoBase = 33;
  private vel: Campo; private resP: Prop; private resN: Campo; private resBaixa: Liga; private eneP: Prop; private apagado: Liga;
  private area = h("div", { class: "area-volante" });
  private pino = h("div", { class: "pino" }, ic("volante"));
  private trilho = h("div", { class: "trilho-volante" }, ic("esquerda"), this.pino, ic("direita"));
  private botoes = new Map<IdBotao, Bt>();
  private vagas: Vaga[] = [];
  private nitro: HTMLElement; private nitroP: Prop; private nitroLig: Liga; private nitroSem: Liga;
  private extras: { sir: Liga; hol: Liga };
  private dica = h("div", { class: "dica-mira", hidden: true }, T.corrida.mira);
  private ene: HTMLElement;
  private dedos = new Map<number, Bt>();
  private dedoVolante = -1;
  private x0 = 0;
  private lados = new Map<number, number>();
  private fug = true;

  constructor(private entrada: Entrada) {
    super("celular");
    const vel = h("b", { class: "vel-n" });
    const resN = h("b");
    const res = h("div", { class: "barra resist" }, ic("resistencia"), h("span", { class: "trilho" }, h("span", { class: "cheio" })), resN);
    this.ene = h("div", { class: "barra nitro" }, ic("nitro"), h("span", { class: "trilho" }, h("span", { class: "cheio" })));
    const estado = h("div", { class: "estado" }, h("div", { class: "vel" }, vel, h("span", {}, T.geral.kmh)), h("div", { class: "barras" }, res, this.ene));
    this.vel = new Campo(vel);
    this.resP = new Prop(res, "--p");
    this.resN = new Campo(resN);
    this.resBaixa = new Liga(res, "baixa");
    this.eneP = new Prop(this.ene, "--p");
    this.apagado = new Liga(estado, "apagado");
    this.area.append(this.trilho);

    const q = entrada.toque;
    const simples = (id: IdBotao, icon: string, nome: string, a: () => void, s: (dentro: boolean) => void = () => undefined): HTMLElement => {
      const el = h("button", { class: `bt-toque b-${id}`, type: "button", "aria-label": nome, tabindex: "-1" }, ic(icon), h("span", { class: "vaga-nome" }, nome));
      this.botoes.set(id, { id, el, aperta: a, solta: s });
      return el;
    };
    this.nitro = simples("nitro", "nitro", T.corrida.nitro, () => (q.nitro = true), () => (q.nitro = false));
    this.nitro.append(h("span", { class: "anel" }));
    this.nitroP = new Prop(this.nitro, "--p");
    this.nitroLig = new Liga(this.nitro, "aceso");
    this.nitroSem = new Liga(this.nitro, "sem-energia");
    simples("freio", "freio", T.corrida.freio, () => (q.freio = true), () => (q.freio = false));
    simples("tras", "olharTras", T.corrida.tras, () => (q.tras = true), () => (q.tras = false));
    const sir = simples("sirene", "sirene", T.corrida.sirene, () => (q.sirene = true));
    const hol = simples("holofote", "holofote", T.corrida.holofote, () => (q.holofote = true));
    simples("mensagem", "mensagem", T.corrida.mensagem, () => (q.mensagem = true));
    simples("pausa", "pausa", T.corrida.pausa, () => undefined, (d) => { if (d) q.pausa = true; });
    this.extras = { sir: new Liga(sir, "ligado"), hol: new Liga(hol, "ligado") };
    for (let i = 0; i < 4; i++) {
      const v = new Vaga("button", "bt-toque b-uso", null);
      v.el.tabIndex = -1;
      this.vagas.push(v);
      const id = `u${i}` as IdBotao;
      this.botoes.set(id, {
        id, el: v.el,
        aperta: () => {
          if (this.miravel(i)) {
            q.mirando = i;
            this.dica.hidden = false;
          } else q.usar = i;
        },
        solta: (dentro) => {
          if (q.mirando === i) {
            q.mirando = -1;
            this.dica.hidden = true;
            if (dentro) q.usar = i;
          }
        },
      });
    }
    this.raiz.append(this.area, this.mapa, estado, this.cerco, this.avisos, this.setas, ...[...this.botoes.values()].map((b) => b.el), this.redeEl, this.dica, this.grande);
    this.ligarDedos();
  }
  private miravel(i: number): boolean {
    const v = this.eu;
    if (!v || v.fug) return false;
    return COM_MIRA.has(FUNCOES[[v.func0, v.func1, v.func2, v.func3][i]!]!);
  }

  private ligarDedos(): void {
    const r = this.raiz;
    const achar = (alvo: EventTarget | null): Bt | null => {
      const e = alvo instanceof Element ? alvo.closest(".bt-toque") : null;
      if (e) for (const b of this.botoes.values()) if (b.el === e) return b;
      return null;
    };
    r.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      const b = achar(e.target);
      if (b) {
        this.dedos.set(e.pointerId, b);
        b.el.classList.add("apertado");
        try { b.el.setPointerCapture(e.pointerId); } catch { /* toque já terminou */ }
        this.entrada.vibrar(0.25, 12);
        b.aperta();
      } else if (e.target instanceof Element && e.target.closest(".area-volante")) {
        try { this.area.setPointerCapture(e.pointerId); } catch { /* toque já terminou */ }
        if (prefs.direcao === "lados") {
          this.lados.set(e.pointerId, this.ladoDe(e.clientX));
          this.somarLados();
        } else {
          this.dedoVolante = e.pointerId;
          this.x0 = e.clientX;
          this.virar(e.clientX);
        }
      }
    });
    r.addEventListener("pointermove", (e) => {
      if (e.pointerId === this.dedoVolante) this.virar(e.clientX);
      else if (this.lados.has(e.pointerId)) {
        this.lados.set(e.pointerId, this.ladoDe(e.clientX));
        this.somarLados();
      } else {
        const b = this.dedos.get(e.pointerId);
        if (b && this.entrada.toque.mirando >= 0) b.el.classList.toggle("cancela", !this.dentro(b.el, e.clientX, e.clientY));
      }
    });
    const fim = (e: PointerEvent): void => {
      if (e.pointerId === this.dedoVolante) {
        this.dedoVolante = -1;
        this.entrada.toque.dirigindo = false;
        this.entrada.toque.volante = 0;
        this.pino.style.transform = "";
        this.area.classList.remove("ativa");
      }
      if (this.lados.delete(e.pointerId)) this.somarLados();
      const b = this.dedos.get(e.pointerId);
      if (b) {
        this.dedos.delete(e.pointerId);
        b.el.classList.remove("apertado", "cancela");
        b.solta(e.type === "pointerup" && this.dentro(b.el, e.clientX, e.clientY));
      }
    };
    r.addEventListener("pointerup", fim);
    r.addEventListener("pointercancel", fim);
    r.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  private dentro(el: HTMLElement, x: number, y: number): boolean {
    const c = el.getBoundingClientRect(), f = 14;
    return x > c.left - f && x < c.right + f && y > c.top - f && y < c.bottom + f;
  }
  private ladoDe(x: number): number {
    const c = this.area.getBoundingClientRect();
    return x < c.left + c.width / 2 ? -1 : 1;
  }
  private somarLados(): void {
    let v = 0;
    for (const l of this.lados.values()) v = l;
    const q = this.entrada.toque;
    q.dirigindo = this.lados.size > 0;
    q.volante = v * Math.min(1, 0.85 * prefs.sensibilidade);
    this.area.classList.toggle("esq", v < 0);
    this.area.classList.toggle("dir", v > 0);
  }
  private virar(x: number): void {
    const alc = 62 / prefs.sensibilidade;
    let d = x - this.x0;
    // passou do fim do curso: o centro acompanha o dedo, para a volta ser na hora
    if (Math.abs(d) > alc * 1.25) {
      this.x0 = x - Math.sign(d) * alc * 1.25;
      d = x - this.x0;
    }
    const n = Math.max(-1, Math.min(1, d / alc)), m = Math.abs(n) < 0.05 ? 0 : Math.abs(n);
    const q = this.entrada.toque;
    q.dirigindo = true;
    q.volante = Math.sign(n) * Math.pow(m, 1.25);
    this.pino.style.transform = `translateX(${n * 56}px) rotate(${n * 70}deg)`;
    this.area.classList.add("ativa");
  }

  override comecar(p: Partida): void {
    super.comecar(p);
    this.fug = p.eu.fug;
    this.dedos.clear();
    this.lados.clear();
    this.dedoVolante = -1;
    this.dica.hidden = true;
    for (const b of this.botoes.values()) b.el.classList.remove("apertado", "cancela");
    const some: IdBotao[] = p.eu.fug ? ["u3", "sirene", "holofote", "mensagem"] : ["nitro"];
    for (const b of this.botoes.values()) b.el.hidden = some.includes(b.id);
    this.ene.hidden = p.eu.fug;
    this.arrumar();
  }
  override arrumar(): void {
    super.arrumar();
    const k = escalaBotoes(innerWidth, innerHeight);
    const pausa = lugar("pausa", this.fug), larguraPausa = pausa.x * k + Math.max(56, pausa.d * pausa.e * k) / 2;
    // o mapa fica sempre ao lado do botão de pausa, em qualquer tamanho de interface
    this.raiz.style.setProperty("--pausa", `${larguraPausa < innerWidth * 0.3 && pausa.y * k < innerHeight * 0.35 ? larguraPausa + 12 : 14}px`);
    this.raiz.style.setProperty("--k", String(k));
    this.raiz.classList.toggle("canhoto", prefs.canhoto);
    this.raiz.dataset["direcao"] = prefs.direcao;
    for (const b of this.botoes.values()) {
      const l = lugar(b.id, this.fug), d = Math.max(56, l.d * l.e * k);
      const dir = (l.canto === "dir") !== prefs.canhoto;
      const st = b.el.style;
      st.width = st.height = `${d}px`;
      st.left = st.right = st.top = st.bottom = "auto";
      st[dir ? "right" : "left"] = `calc(${Math.max(2, l.x * k - d / 2)}px + var(--sa-${dir ? "d" : "e"}))`;
      st[l.alto ? "top" : "bottom"] = `calc(${Math.max(2, l.y * k - d / 2)}px + var(--sa-${l.alto ? "c" : "b"}))`;
    }
  }
  /** caixas dos botões, para o teste automático conferir tamanho e espaço */
  caixas(): { id: string; r: DOMRect }[] {
    return [...this.botoes.values()].filter((b) => !b.el.hidden).map((b) => ({ id: b.id, r: b.el.getBoundingClientRect() }));
  }
  protected desenhar(p: Partida): void {
    const v = p.eu, fio = v.tFio > 0;
    this.apagado.por(fio);
    this.vel.texto(fio ? "– –" : Math.round(v.v * 3.6));
    const r = Math.max(0, v.resist / v.dados.resistencia);
    this.resP.por(Math.round(r * 100) / 100);
    this.resN.texto(Math.max(0, Math.ceil(v.resist)));
    this.resBaixa.por(r < 0.34);
    if (v.fug) {
      this.nitroP.por(Math.round(v.nitro) / 100);
      this.nitroLig.por(v.nitroLigado > 0);
      this.nitroSem.por(v.nitro < 8 || fio);
      this.vagas[0]!.item(v.item0, 0);
      this.vagas[1]!.item(v.item1, 0);
      this.vagas[2]!.item(v.item2, 0);
    } else {
      this.eneP.por(Math.round(v.energia) / 100);
      for (let i = 0; i < 4; i++) this.vagas[i]!.funcao(p.mundo, v, i);
      this.extras.sir.por(v.sirene > 0);
      this.extras.hol.por(v.holofote > 0);
    }
  }
}
