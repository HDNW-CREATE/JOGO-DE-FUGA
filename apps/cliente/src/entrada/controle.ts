import type { Acao } from "./teclado.ts";

/** Controle de videogame no desenho padrão dos navegadores. */
const BOTOES: Partial<Record<Acao, number>> = { nitro: 0, mao: 1, uso1: 2, uso2: 3, uso3: 5, uso4: 4, sirene: 12, holofote: 15, mensagem: 14, tras: 11, pausa: 9 };

export class Controle {
  volante = 0;
  acel = 0;
  freio = 0;
  ligado = false;
  private antes: boolean[] = [];
  private agora: boolean[] = [];
  private pad: Gamepad | null = null;
  aoUsar: () => void = () => undefined;

  ler(): void {
    let p: Gamepad | null = null;
    try {
      for (const g of navigator.getGamepads?.() ?? []) if (g?.connected && (!p || g.mapping === "standard")) p = g;
    } catch { /* navegador bloqueou o controle */ }
    this.pad = p;
    this.ligado = !!p;
    const t = this.antes;
    this.antes = this.agora;
    this.agora = t;
    if (!p) {
      this.volante = this.acel = this.freio = 0;
      this.agora.length = 0;
      return;
    }
    const e = p.axes[0] ?? 0;
    const z = Math.abs(e) < 0.14 ? 0 : (Math.abs(e) - 0.14) / 0.86;
    this.volante = Math.sign(e) * Math.pow(z, 1.35);
    this.acel = p.buttons[7]?.value ?? 0;
    this.freio = p.buttons[6]?.value ?? 0;
    let mexeu = z > 0.2 || this.acel > 0.2 || this.freio > 0.2;
    for (let i = 0; i < p.buttons.length; i++) {
      this.agora[i] = p.buttons[i]!.pressed;
      if (this.agora[i]) mexeu = true;
    }
    if (mexeu) this.aoUsar();
  }
  aperta(a: Acao): boolean {
    const b = BOTOES[a];
    return b !== undefined && !!this.agora[b];
  }
  desceu(a: Acao): boolean {
    const b = BOTOES[a];
    return b !== undefined && !!this.agora[b] && !this.antes[b];
  }
  /** navegação nos menus */
  menu(): "cima" | "baixo" | "esquerda" | "direita" | "ok" | "volta" | null {
    const d = (i: number) => !!this.agora[i] && !this.antes[i];
    return d(12) ? "cima" : d(13) ? "baixo" : d(14) ? "esquerda" : d(15) ? "direita" : d(0) ? "ok" : d(1) ? "volta" : null;
  }
  vibrar(forca: number, ms: number): void {
    const v = (this.pad as unknown as { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } } | null)?.vibrationActuator;
    v?.playEffect?.("dual-rumble", { duration: ms, strongMagnitude: Math.min(1, forca), weakMagnitude: Math.min(1, forca * 0.7) })?.catch(() => undefined);
  }
}
