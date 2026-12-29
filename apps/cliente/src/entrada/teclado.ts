/** Ações do jogador. No PC cada uma pode ter até duas teclas, trocáveis no menu. */
export const ACOES = ["esquerda", "direita", "acelerar", "frear", "nitro", "mao", "uso1", "uso2", "uso3", "uso4", "sirene", "holofote", "tras", "mensagem", "pausa"] as const;
export type Acao = (typeof ACOES)[number];

export const TECLAS_PADRAO: Record<Acao, string[]> = {
  esquerda: ["KeyA", "ArrowLeft"], direita: ["KeyD", "ArrowRight"], acelerar: ["KeyW", "ArrowUp"], frear: ["KeyS", "ArrowDown"],
  nitro: ["ShiftLeft", "ShiftRight"], mao: ["Space"], uso1: ["Digit1", "Numpad1"], uso2: ["Digit2", "Numpad2"], uso3: ["Digit3", "Numpad3"], uso4: ["Digit4", "Numpad4"],
  sirene: ["KeyQ"], holofote: ["KeyF"], tras: ["KeyC"], mensagem: ["KeyT"], pausa: ["Escape"],
};

const NOMES: Record<string, string> = {
  ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", ShiftLeft: "Shift", ShiftRight: "Shift dir.", Space: "Espaço", Escape: "Esc", ControlLeft: "Ctrl", ControlRight: "Ctrl dir.",
  AltLeft: "Alt", AltRight: "Alt dir.", Enter: "Enter", Tab: "Tab", Backspace: "Apagar", CapsLock: "Caps", Semicolon: "Ç", Comma: ",", Period: ".", Slash: ";", Quote: "~", BracketLeft: "´", BracketRight: "[", Minus: "-", Equal: "=", Backquote: "'",
};
export function nomeTecla(c: string | undefined): string {
  if (!c) return "—";
  return NOMES[c] ?? c.replace(/^Key/, "").replace(/^Digit/, "").replace(/^Numpad/, "Num ");
}

/** Guarda as teclas apertadas. Os toques rápidos não se perdem entre dois quadros. */
export class Teclado {
  private baixo = new Set<string>();
  private novas = new Set<string>();
  ativo = false; // só captura as teclas durante a corrida
  aoUsar: () => void = () => undefined;
  constructor(private mapa: () => Record<Acao, string[]>) {
    addEventListener("keydown", (e) => {
      if (e.metaKey || (e.ctrlKey && e.code !== "ControlLeft" && e.code !== "ControlRight")) return;
      if (ehCampo(e.target) || !e.code) return; // digitar num campo não é jogar
      this.aoUsar();
      if (!this.ativo) return;
      if (!e.repeat) this.novas.add(e.code);
      this.baixo.add(e.code);
      if (this.usada(e.code)) e.preventDefault();
    });
    addEventListener("keyup", (e) => {
      this.baixo.delete(e.code);
    });
    addEventListener("blur", () => this.soltar());
  }
  private usada(c: string): boolean {
    const m = this.mapa();
    for (const a of ACOES) if (m[a].includes(c)) return true;
    return false;
  }
  soltar(): void {
    this.baixo.clear();
    this.novas.clear();
  }
  aperta(a: Acao): boolean {
    for (const c of this.mapa()[a]) if (this.baixo.has(c) || this.novas.has(c)) return true;
    return false;
  }
  /** verdadeiro só no quadro em que a tecla desceu */
  desceu(a: Acao): boolean {
    for (const c of this.mapa()[a]) if (this.novas.has(c)) return true;
    return false;
  }
  /** número de 1 a 9, para as mensagens rápidas */
  numero(n: number): boolean {
    return this.novas.has(`Digit${n}`) || this.novas.has(`Numpad${n}`);
  }
  fimDoQuadro(): void {
    this.novas.clear();
  }
}
export function ehCampo(t: EventTarget | null): boolean {
  return t instanceof HTMLInputElement && t.type !== "range" && t.type !== "checkbox";
}
