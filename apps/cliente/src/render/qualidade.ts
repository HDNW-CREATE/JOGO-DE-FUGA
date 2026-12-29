import type { Preferencias } from "../guardar.ts";
import type { Cena } from "./cena.ts";

/** Ordem de economia: reflexo, luz volumétrica, desfoque, partículas e, por último, a resolução. */
const PASSOS = 9;
const RESOLUCAO = [1, 0.86, 0.74, 0.62, 0.52];

/** Mede o tempo de cada quadro. Passou de 20 ms por 2 s: economiza. Folgou: devolve aos poucos. */
export class Qualidade {
  modo: Preferencias["qualidade"] = "auto";
  nivel = 0;
  media = 16;
  private ruim = 0; private bom = 0; private espera = 6; private folga = 3; private desdeSubida = 99;
  private aplicado = "";
  constructor(private cena: Cena) {}
  /** começo de corrida: não julga os primeiros segundos */
  descansar(): void {
    this.folga = 2.5;
    this.ruim = 0;
  }
  quadro(dt: number, medir: () => void): void {
    if (dt <= 0 || dt > 0.5) return;
    this.media += (dt * 1000 - this.media) * 0.06;
    if (this.modo === "auto") {
      this.desdeSubida += dt;
      if (this.folga > 0) this.folga -= dt;
      else if (this.media > 20) {
        this.bom = 0;
        this.ruim += dt;
        // muito lento: não espera os 2 s inteiros
        if (this.ruim > (this.media > 45 ? 0.7 : 2) && this.nivel < PASSOS) {
          this.nivel += this.media > 45 && this.nivel < 3 ? 3 - this.nivel : 1;
          // voltou a pesar logo depois de melhorar: espera mais antes de tentar de novo
          if (this.desdeSubida < 12) this.espera = Math.min(90, this.espera * 2);
          this.ruim = 0;
          this.folga = 0.8;
        }
      } else {
        this.ruim = Math.max(0, this.ruim - dt);
        this.bom = this.media < 17.6 ? this.bom + dt : 0;
        if (this.bom > this.espera && this.nivel > 0) {
          this.nivel--;
          this.bom = 0;
          this.desdeSubida = 0;
          this.folga = 0.8;
        }
      }
    }
    this.aplicar(medir);
  }
  private aplicar(medir: () => void): void {
    const n = this.modo === "alta" ? 0 : this.modo === "media" ? 2 : this.modo === "baixa" ? 7 : this.nivel;
    const k = this.modo + n;
    if (k === this.aplicado) return;
    this.aplicado = k;
    const p = this.cena.tec.poupada;
    p.reflexo = n >= 1;
    p.volumetrica = n >= 2;
    p.desfoque = n >= 3;
    this.cena.tetoParticulas = (this.cena.op.celular ? 420 : 700) * (n >= 4 ? 0.4 : 1);
    const e = RESOLUCAO[Math.max(0, Math.min(RESOLUCAO.length - 1, n - 4))]!;
    if (e !== this.cena.escala) {
      this.cena.escala = e;
      medir();
    }
  }
}
