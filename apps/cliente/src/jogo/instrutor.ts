import type { Evento } from "@fuga/regras";
import { prefs } from "../guardar.ts";
import { nomeTecla, type Acao } from "../entrada/teclado.ts";
import { h, ic } from "../interface/dom.ts";
import { T, com } from "../textos/texto.ts";
import type { Partida } from "./partida.ts";

/** Em que metro da pista de treino cada lição aparece. */
const LICOES: [number, number, string][] = [[0, 0, "volante"], [385, 1, "p-obra"], [840, 4, "alerta"], [1050, 2, "blindagem"], [1290, 3, "nitro"], [1530, 7, "reparo"], [1740, 5, "olharTras"], [1900, 2, "fumaca"], [2110, 6, "velocidade"], [2340, 7, "reparo"]];

/** Mostra as instruções do treino, uma por vez, com as teclas ou os toques certos. */
export class Instrutor {
  readonly el = h("div", { class: "instrutor", hidden: true, role: "status" });
  private atual = -1;
  private ligado = false;
  private celular: () => boolean = () => false;
  comecar(p: Partida, celular: () => boolean): void {
    this.ligado = p.treino;
    this.celular = celular;
    this.atual = -1;
    this.el.hidden = !p.treino;
  }
  fechar(): void {
    this.ligado = false;
    this.el.hidden = true;
  }
  evento(_e: Evento, _p: Partida): void { /* as lições seguem a pista; não dependem de acertar */ }
  atualizar(p: Partida): void {
    if (!this.ligado) return;
    if (p.fim) {
      this.fechar();
      return;
    }
    let i = 0;
    while (i + 1 < LICOES.length && p.eu.s >= LICOES[i + 1]![0]) i++;
    const chave = i + (this.celular() ? 100 : 0);
    if (chave === this.atual) return;
    this.atual = chave;
    const [, n, icone] = LICOES[i]!;
    const teclas = Object.fromEntries((Object.keys(prefs.teclas) as Acao[]).map((a) => [a, nomeTecla(prefs.teclas[a][0])]));
    this.el.replaceChildren(ic(icone), h("p", {}, com((this.celular() ? T.treino.passosCelular : T.treino.passosPC)[n]!, teclas)), h("small", {}, `${i + 1}/${LICOES.length}`));
    this.el.classList.remove("entra");
    void this.el.offsetWidth;
    this.el.classList.add("entra");
  }
}
