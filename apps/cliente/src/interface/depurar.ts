import type { App } from "../app.ts";
import { Online } from "../rede/online.ts";
import { TECNICAS } from "../render/tecnicas.ts";
import { h } from "./dom.ts";

const NOMES = ["1 Ruído procedural", "2 Mapa de normais", "3 Rugosidade", "4 Oclusão de ambiente", "5 Céu", "6 Sombras suaves", "7 Reflexo planar", "8 Dispersão de luz", "9 Partículas", "10 Luz volumétrica", "11 Desfoque de movimento", "12 Correção de cor"];

/** Painel de testes (?debug=1): liga, desliga e gradua cada técnica visual. Tecla P esconde. */
export class Depurador {
  readonly el = h("aside", { class: "depurar" });
  private n = h("pre");
  constructor(private app: App) {
    const t = app.cena.tec;
    this.el.append(h("b", {}, "Técnicas visuais (P esconde)"), this.n);
    TECNICAS.forEach((k, i) => {
      const lig = h("input", { type: "checkbox", id: "t-" + k });
      lig.checked = t.ligada[k];
      lig.addEventListener("change", () => (t.ligada[k] = lig.checked));
      const r = h("input", { type: "range", min: "0", max: "1", step: "0.05", "aria-label": NOMES[i]! });
      r.value = String(t.forca[k]);
      const v = h("output", {}, "1,00");
      r.addEventListener("input", () => {
        t.forca[k] = Number(r.value);
        v.textContent = Number(r.value).toFixed(2).replace(".", ",");
      });
      this.el.append(h("div", {}, lig, h("label", { for: "t-" + k }, NOMES[i]!), r, v));
    });
    const cam = (nome: string, k: "distancia" | "altura", min: number, max: number): void => {
      const r = h("input", { type: "range", min: String(min), max: String(max), step: "0.05", "aria-label": nome }), v = h("output", {}, app.cena.op[k].toFixed(2));
      r.value = String(app.cena.op[k]);
      r.addEventListener("input", () => {
        app.cena.op[k] = Number(r.value);
        v.textContent = Number(r.value).toFixed(2);
      });
      this.el.append(h("div", {}, h("span"), h("label", {}, nome), r, v));
    };
    cam("Câmera: distância", "distancia", 4, 12);
    cam("Câmera: altura", "altura", 1.4, 5);
    for (const e of ["pointerdown", "keydown", "click"]) this.el.addEventListener(e, (x) => x.stopPropagation());
    addEventListener("keydown", (e) => { if (e.code === "KeyP") this.el.hidden = !this.el.hidden; });
  }
  numeros(qps: number): void {
    const a = this.app, p = a.partida, q = a.qualidade;
    this.n.textContent = `${qps.toFixed(0)} qps  ${q.media.toFixed(1)} ms  economia ${q.nivel}  resolução ${Math.round(a.cena.escala * 100)}%\n` +
      (p ? `s ${p.eu.s.toFixed(0)}  x ${p.eu.x.toFixed(2)}  carro ${(a.cena.carroTela.larg * 100).toFixed(1)}% da tela` : "menu") +
      (p instanceof Online ? `\nping ${a.sala?.ping.toFixed(0)} ms  correções grandes ${p.correcoes}` : "");
  }
}
