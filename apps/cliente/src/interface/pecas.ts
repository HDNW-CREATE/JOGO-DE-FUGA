import { h, ic } from "./dom.ts";
import { T } from "../textos/texto.ts";

/** Peças usadas em várias telas. */
export const IMG_CUPE = ["cupe-laranja", "cupe-verde-ipe", "cupe-azul-petroleo", "cupe-branco", "cupe-grafite"];
export function carro(nome: string, classe = ""): HTMLImageElement {
  return h("img", { class: "carro " + classe, src: `img/carros/${nome}.webp`, alt: "", draggable: "false" });
}
/** Cabeçalho em forma de placa de rodovia, com o botão de voltar. */
export function cabeca(titulo: string, voltar: (() => void) | null, extra?: Node): HTMLElement {
  return h("header", { class: "cabeca" },
    voltar ? h("button", { class: "bt redondo", type: "button", "aria-label": T.geral.voltar, onclick: voltar }, ic("voltar")) : null,
    h("h1", {}, titulo), extra ?? null);
}
/** Escolha entre poucas opções, uma ao lado da outra. */
export function opcoes<V extends string | number | boolean>(rotulo: string, lista: { v: V; t: string; icone?: string }[], atual: V, mudar: (v: V) => void): HTMLElement {
  const g = h("div", { class: "opcoes", role: "radiogroup", "aria-label": rotulo });
  for (const o of lista) {
    const b = h("button", { type: "button", class: "op", role: "radio", "aria-checked": String(o.v === atual) }, o.icone ? ic(o.icone) : null, h("span", {}, o.t));
    b.addEventListener("click", () => {
      for (const x of g.children) x.setAttribute("aria-checked", String(x === b));
      mudar(o.v);
    });
    g.append(b);
  }
  return g;
}
export function linha(rotulo: string, controle: Node, texto?: string): HTMLElement {
  return h("div", { class: "linha" }, h("div", { class: "linha-t" }, h("span", {}, rotulo), texto ? h("small", {}, texto) : null), controle);
}
export function chave(rotulo: string, v: boolean, mudar: (v: boolean) => void, texto?: string): HTMLElement {
  return linha(rotulo, opcoes(rotulo, [{ v: true, t: T.geral.ligado }, { v: false, t: T.geral.desligado }], v, mudar), texto);
}
export function regua(rotulo: string, v: number, min: number, max: number, passo: number, mostrar: (v: number) => string, mudar: (v: number) => void, icone?: string): HTMLElement {
  const n = h("output", {}, mostrar(v));
  const r = h("input", { type: "range", min: String(min), max: String(max), step: String(passo), "aria-label": rotulo });
  r.value = String(v);
  const pinta = (): void => r.style.setProperty("--p", String((Number(r.value) - min) / (max - min)));
  pinta();
  r.addEventListener("input", () => {
    n.textContent = mostrar(Number(r.value));
    pinta();
    mudar(Number(r.value));
  });
  const l = linha(rotulo, h("div", { class: "regua" }, r, n));
  if (icone) l.querySelector(".linha-t")!.prepend(ic(icone));
  return l;
}
