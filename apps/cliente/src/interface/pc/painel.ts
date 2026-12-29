import type { Partida } from "../../jogo/partida.ts";
import { prefs } from "../../guardar.ts";
import { nomeTecla } from "../../entrada/teclado.ts";
import { T } from "../../textos/texto.ts";
import { Campo, Liga, Prop, h, ic } from "../dom.ts";
import { Painel, Vaga } from "../painel.ts";

const RISCOS = 26;

/** Painel do PC: mapa à esquerda, itens embaixo ao centro com a tecla, velocidade e nitro embaixo à direita. */
export class PainelPC extends Painel {
  private vel: Campo; private riscos: Prop; private resP: Prop; private resN: Campo; private resBaixa: Liga; private nitP: Prop; private nitCheio: Liga; private nitNome: Campo;
  private vagas: Vaga[] = [];
  private teclas: HTMLElement[] = [];
  private extras: { sir: Liga; hol: Liga };
  private apagado: Liga; private quente: Liga;
  private faixa = h("div", { class: "vagas" });
  private extra: HTMLElement;

  constructor() {
    super("pc");
    // mostrador de velocidade em riscos, como painel de carro
    let r = "";
    for (let i = 0; i < RISCOS; i++) {
      const a = (-205 + (i / (RISCOS - 1)) * 200) * (Math.PI / 180), c = Math.cos(a), s = Math.sin(a), g = i % 5 === 0 ? 78 : 84;
      r += `<line x1="${(110 + c * g).toFixed(1)}" y1="${(104 + s * g).toFixed(1)}" x2="${(110 + c * 98).toFixed(1)}" y2="${(104 + s * 98).toFixed(1)}" style="--i:${i / RISCOS}"/>`;
    }
    const arco = document.createElement("div");
    arco.className = "arco";
    arco.innerHTML = `<svg viewBox="0 0 220 150" aria-hidden="true">${r}</svg>`;
    const vel = h("b", { class: "vel-n" });
    const resN = h("b"), res = h("div", { class: "barra resist" }, ic("resistencia"), h("span", { class: "trilho" }, h("span", { class: "cheio" })), resN);
    const nn = h("em"), nit = h("div", { class: "barra nitro" }, ic("nitro"), h("span", { class: "trilho" }, h("span", { class: "cheio" })), nn);
    const quadro = h("div", { class: "quadro" }, arco, h("div", { class: "vel" }, vel, h("span", {}, T.geral.kmh)), res, nit);
    for (let i = 0; i < 4; i++) {
      const k = h("kbd");
      const v = new Vaga("div", "placa", k);
      this.teclas.push(k);
      this.vagas.push(v);
      this.faixa.append(v.el);
    }
    const sir = h("div", { class: "extra" }, ic("sirene"), h("kbd")), hol = h("div", { class: "extra" }, ic("holofote"), h("kbd")), msg = h("div", { class: "extra" }, ic("mensagem"), h("kbd"));
    this.extra = h("div", { class: "extras" }, sir, hol, msg);
    this.raiz.append(this.mapa, this.cerco, this.avisos, this.setas, this.faixa, this.extra, quadro, this.redeEl, this.grande);
    this.vel = new Campo(vel);
    this.riscos = new Prop(arco, "--v");
    this.resP = new Prop(res, "--p");
    this.resN = new Campo(resN);
    this.resBaixa = new Liga(res, "baixa");
    this.nitP = new Prop(nit, "--p");
    this.nitCheio = new Liga(nit, "aceso");
    this.nitNome = new Campo(nn);
    this.apagado = new Liga(quadro, "apagado");
    this.quente = new Liga(quadro, "quente");
    this.extras = { sir: new Liga(sir, "ligado"), hol: new Liga(hol, "ligado") };
  }
  override comecar(p: Partida): void {
    super.comecar(p);
    const n = p.eu.fug ? 3 : 4;
    this.vagas.forEach((v, i) => (v.el.hidden = i >= n));
    this.extra.hidden = p.eu.fug;
    this.arrumar();
  }
  override arrumar(): void {
    super.arrumar();
    (["uso1", "uso2", "uso3", "uso4"] as const).forEach((a, i) => (this.teclas[i]!.textContent = nomeTecla(prefs.teclas[a][0])));
    const k = this.extra.querySelectorAll("kbd");
    (["sirene", "holofote", "mensagem"] as const).forEach((a, i) => (k[i]!.textContent = nomeTecla(prefs.teclas[a][0])));
  }
  protected desenhar(p: Partida): void {
    const v = p.eu, kmh = Math.round(v.v * 3.6);
    const fio = v.tFio > 0;
    this.apagado.por(fio);
    this.vel.texto(fio ? "– –" : kmh);
    this.riscos.por(fio ? 0 : Math.round((kmh / 280) * 100) / 100);
    const r = Math.max(0, v.resist / v.dados.resistencia);
    this.resP.por(Math.round(r * 100) / 100);
    this.resN.texto(Math.max(0, Math.ceil(v.resist)));
    this.resBaixa.por(r < 0.34);
    const nit = v.fug ? v.nitro / 100 : v.energia / 100;
    this.nitP.por(Math.round(nit * 100) / 100);
    this.nitCheio.por(v.nitroLigado > 0 || v.tTurbo > 0);
    this.quente.por(v.nitroLigado > 0 || v.tTurbo > 0);
    this.nitNome.texto(v.fug ? nomeTecla(prefs.teclas.nitro[0]) : T.corrida.energia);
    if (v.fug) {
      this.vagas[0]!.item(v.item0, 0);
      this.vagas[1]!.item(v.item1, 0);
      this.vagas[2]!.item(v.item2, 0);
    } else for (let i = 0; i < 4; i++) this.vagas[i]!.funcao(p.mundo, v, i);
    this.extras.sir.por(v.sirene > 0);
    this.extras.hol.por(v.holofote > 0);
  }
}
