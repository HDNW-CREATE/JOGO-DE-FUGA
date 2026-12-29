/** Direção virando o aparelho. No iPhone precisa de permissão, dada depois de um toque, e só em endereço https. */
export class Inclinacao {
  graus = 0;
  ativa = false;
  recebeu = false;
  private ouvinte = (e: DeviceOrientationEvent): void => {
    if (e.beta === null || e.gamma === null) return;
    this.recebeu = true;
    const a = (screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0) as number;
    // deitado, o "volante" é a inclinação beta; em pé é a gamma
    const g = a === 90 ? e.beta : a === 270 || a === -90 ? -e.beta : a === 180 ? -e.gamma : e.gamma;
    this.graus += (g - this.graus) * 0.35;
  };
  static existe(): boolean {
    return typeof DeviceOrientationEvent !== "undefined" && isSecureContext;
  }
  /** Devolve falso quando não deu: quem chama volta para o volante deslizante. */
  async ligar(): Promise<boolean> {
    if (this.ativa) return true;
    if (!Inclinacao.existe()) return false;
    try {
      const D = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
      if (D.requestPermission && (await D.requestPermission()) !== "granted") return false;
    } catch {
      return false;
    }
    addEventListener("deviceorientation", this.ouvinte);
    this.ativa = true;
    // alguns aparelhos dizem que têm o sensor e nunca mandam nada
    await new Promise((ok) => setTimeout(ok, 700));
    if (!this.recebeu) {
      this.desligar();
      return false;
    }
    return true;
  }
  desligar(): void {
    removeEventListener("deviceorientation", this.ouvinte);
    this.ativa = false;
    this.recebeu = false;
  }
  volante(zero: number, sens: number): number {
    const g = this.graus - zero;
    const m = Math.abs(g) < 1.6 ? 0 : Math.abs(g) - 1.6;
    return Math.max(-1, Math.min(1, (Math.sign(g) * m * sens) / 20));
  }
}
