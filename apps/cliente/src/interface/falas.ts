import type { Controle } from "../entrada/controle.ts";
import type { Teclado } from "../entrada/teclado.ts";
import { T } from "../textos/texto.ts";
import { h, ic } from "./dom.ts";

/** Mensagens rápidas da equipe de polícia: cinco frases prontas, sem bate-papo livre. */
export class Falas {
  readonly el = h("div", { class: "falas", hidden: true });
  aberta = false;
  constructor(private dizer: (n: number) => void) {
    this.el.append(h("div", { class: "falas-t" }, ic("mensagem"), T.corrida.falasTitulo));
    T.corrida.falas.forEach((f, i) => {
      const b = h("button", { type: "button", class: "fala", tabindex: "-1" }, h("kbd", {}, String(i + 1)), f);
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.escolher(i);
      });
      this.el.append(b);
    });
  }
  private escolher(i: number): void {
    this.dizer(i);
    this.fechar();
  }
  alternar(): void {
    this.aberta = !this.aberta;
    this.el.hidden = !this.aberta;
    document.documentElement.classList.toggle("falando", this.aberta); // no PC, o mapa dá lugar às frases
  }
  fechar(): void {
    this.aberta = false;
    this.el.hidden = true;
    document.documentElement.classList.remove("falando");
  }
  teclas(t: Teclado, c: Controle): void {
    for (let i = 0; i < 5; i++) if (t.numero(i + 1)) {
      this.escolher(i);
      return;
    }
    // no controle, os quatro botões de função e o nitro escolhem as frases
    (["uso1", "uso2", "uso3", "uso4", "nitro"] as const).forEach((a, i) => { if (this.aberta && c.desceu(a)) this.escolher(i); });
  }
}
