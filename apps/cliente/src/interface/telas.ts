import { h } from "./dom.ts";

export interface Tela {
  nome: string;
  el: HTMLElement;
  /** o que Esc (ou o botão B do controle) faz */
  voltar?: () => void;
  aoFechar?: () => void;
  /** chamado quando a página muda de tamanho ou o jeito de jogar muda */
  arrumar?: () => void;
}

/** Mostra uma tela por vez e cuida de andar pelos botões com setas, Enter e controle. */
export class Telas {
  readonly raiz = h("div", { class: "telas" });
  atual: Tela | null = null;
  /** som de botão */
  aoTocar: (t: "passa" | "ok" | "volta") => void = () => undefined;
  /** verdadeiro enquanto uma tela espera uma tecla (trocar teclas) */
  presa = false;

  constructor() {
    addEventListener("keydown", (e) => {
      if (!this.atual || this.presa || e.ctrlKey || e.metaKey || e.altKey) return;
      const campo = e.target instanceof HTMLInputElement;
      const texto = campo && (e.target as HTMLInputElement).type === "text";
      const faixa = campo && (e.target as HTMLInputElement).type === "range";
      if (e.key === "Escape") {
        if (this.atual.voltar) {
          e.preventDefault();
          this.atual.voltar();
          this.aoTocar("volta");
        }
        return;
      }
      if (texto) return;
      const d = e.key === "ArrowUp" ? "cima" : e.key === "ArrowDown" ? "baixo" : e.key === "ArrowLeft" ? "esquerda" : e.key === "ArrowRight" ? "direita" : null;
      if (!d || (faixa && (d === "esquerda" || d === "direita"))) return;
      e.preventDefault();
      this.andar(d);
    });
    this.raiz.addEventListener("click", (e) => {
      if (e.target instanceof Element && e.target.closest("button")) this.aoTocar("ok");
    });
  }
  abrir(t: Tela, foco = true): void {
    this.fechar();
    this.atual = t;
    t.el.classList.add("tela", "t-" + t.nome);
    t.el.dataset["tela"] = t.nome;
    this.raiz.replaceChildren(t.el);
    document.documentElement.dataset["tela"] = t.nome;
    t.arrumar?.();
    if (foco) (t.el.querySelector<HTMLElement>("[data-foco]") ?? this.focaveis()[0])?.focus({ preventScroll: true });
  }
  fechar(): void {
    const t = this.atual;
    this.atual = null;
    this.presa = false;
    t?.aoFechar?.();
    this.raiz.replaceChildren();
    delete document.documentElement.dataset["tela"];
  }
  private focaveis(): HTMLElement[] {
    return [...this.raiz.querySelectorAll<HTMLElement>("button:not([disabled]), input, a[href], [tabindex='0']")].filter((e) => e.offsetParent !== null);
  }
  /** Vai para o botão mais perto naquela direção. */
  andar(d: "cima" | "baixo" | "esquerda" | "direita"): void {
    const l = this.focaveis();
    const a = document.activeElement as HTMLElement | null;
    if (!a || !this.raiz.contains(a)) {
      l[0]?.focus();
      return;
    }
    const r = a.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let melhor: HTMLElement | null = null, nota = Infinity;
    for (const e of l) {
      if (e === a) continue;
      const q = e.getBoundingClientRect(), x = q.left + q.width / 2 - cx, y = q.top + q.height / 2 - cy;
      const [frente, lado] = d === "cima" ? [-y, x] : d === "baixo" ? [y, x] : d === "esquerda" ? [-x, y] : [x, y];
      if (frente < 4) continue;
      // conta a distância até a beira, para botões largos valerem o mesmo que estreitos
      const folga = d === "cima" || d === "baixo" ? Math.max(0, Math.abs(lado) - (q.width + r.width) / 2) : Math.max(0, Math.abs(lado) - (q.height + r.height) / 2);
      const n = frente + folga * 3 + Math.abs(lado) * 0.15;
      if (n < nota) {
        nota = n;
        melhor = e;
      }
    }
    if (melhor) {
      melhor.focus();
      melhor.scrollIntoView({ block: "nearest" });
      this.aoTocar("passa");
    }
  }
  controle(m: "cima" | "baixo" | "esquerda" | "direita" | "ok" | "volta"): void {
    if (!this.atual) return;
    if (m === "ok") (document.activeElement as HTMLElement | null)?.click();
    else if (m === "volta") this.atual.voltar?.();
    else {
      const a = document.activeElement;
      if (a instanceof HTMLInputElement && a.type === "range" && (m === "esquerda" || m === "direita")) {
        if (m === "direita") a.stepUp(2);
        else a.stepDown(2);
        a.dispatchEvent(new Event("input", { bubbles: true }));
      } else this.andar(m);
    }
  }
}
