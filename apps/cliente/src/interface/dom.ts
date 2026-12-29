import { icone } from "./icones.ts";

type Filho = Node | string | null | undefined | false;
type Attrs = Record<string, unknown>;

/** Cria um elemento. Textos entram como texto, nunca como HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, a: Attrs = {}, ...filhos: Filho[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v as EventListener);
    else if (k === "class") e.className = String(v);
    else if (k === "style") e.style.cssText = String(v);
    else if (k in e && k !== "list" && k !== "type" && typeof v !== "string") (e as unknown as Attrs)[k] = v;
    else e.setAttribute(k, v === true ? "" : String(v));
  }
  for (const f of filhos) if (f !== null && f !== undefined && f !== false) e.append(f);
  return e;
}
export function ic(nome: string, classe = ""): HTMLSpanElement {
  const s = document.createElement("span");
  s.className = "icone " + classe;
  s.innerHTML = icone(nome); // só desenhos do próprio jogo
  return s;
}
export function botao(texto: string, aoClicar: () => void, o: { icone?: string; classe?: string; dica?: string; desligado?: boolean } = {}): HTMLButtonElement {
  return h("button", { class: "bt " + (o.classe ?? ""), type: "button", onclick: aoClicar, disabled: o.desligado ?? false, "aria-label": o.dica },
    o.icone ? ic(o.icone) : null, texto ? h("span", { class: "bt-t" }, texto) : null);
}
export function limpar(e: Element): void {
  e.replaceChildren();
}
/** Escreve só quando muda: não mexe na página à toa durante a corrida. */
export class Campo {
  private v: string | number | null = null;
  constructor(readonly el: HTMLElement | SVGElement) {}
  texto(v: string | number): void {
    if (v === this.v) return;
    this.v = v;
    this.el.textContent = String(v);
  }
}
export class Prop {
  private v: string | number | null = null;
  constructor(readonly el: HTMLElement | SVGElement, readonly nome: string) {}
  por(v: string | number): void {
    if (v === this.v) return;
    this.v = v;
    if (this.nome.startsWith("--") || this.nome === "transform" || this.nome === "opacity" || this.nome === "width" || this.nome === "left" || this.nome === "display") this.el.style.setProperty(this.nome, String(v));
    else this.el.setAttribute(this.nome, String(v));
  }
}
export class Liga {
  private v: boolean | null = null;
  constructor(readonly el: Element, readonly classe: string) {}
  por(v: boolean): void {
    if (v === this.v) return;
    this.v = v;
    this.el.classList.toggle(this.classe, v);
  }
}
