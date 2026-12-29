import { prefs, salvarPrefs } from "../../guardar.ts";
import { T } from "../../textos/texto.ts";
import { botao, h, ic } from "../dom.ts";
import { opcoes } from "../pecas.ts";
import type { Tela } from "../telas.ts";
import { escalaCelular, lugar, padraoDe, type IdBotao } from "./botoes.ts";

const ICONES: Record<IdBotao, string> = { nitro: "nitro", freio: "freio", u0: "nitro", u1: "blindagem", u2: "fumaca", u3: "pregos", tras: "olharTras", sirene: "sirene", holofote: "holofote", mensagem: "mensagem", pausa: "pausa" };
const DA_FUGA: IdBotao[] = ["nitro", "freio", "u0", "u1", "u2", "tras", "pausa"];
const DA_POLICIA: IdBotao[] = ["u0", "u1", "u2", "u3", "freio", "tras", "sirene", "holofote", "mensagem", "pausa"];

/** Editor: arrasta e muda o tamanho de cada botão. Nunca deixa menor que 56 px nem fora da tela. */
export function telaEditor(volta: () => void): Tela {
  let fug = true, sel: IdBotao = "nitro";
  const palco = h("div", { class: "palco" });
  const chaveDe = (id: IdBotao): string => (fug ? "f:" : "p:") + id;
  const desenhar = (): void => {
    const k = escalaCelular(innerWidth, innerHeight);
    palco.replaceChildren(...(fug ? DA_FUGA : DA_POLICIA).map((id) => {
      const l = lugar(id, fug), d = Math.max(56, l.d * l.e * k), dir = (l.canto === "dir") !== prefs.canhoto;
      const nome = id.startsWith("u") ? `${Number(id[1]) + 1}` : id === "nitro" ? T.corrida.nitro : id === "freio" ? T.corrida.freio : (T.corrida as unknown as Record<string, string>)[id] ?? id;
      const el = h("button", { type: "button", class: "bt-toque b-" + id + (id === sel ? " escolhido" : ""), style: `width:${d}px;height:${d}px;${dir ? "right" : "left"}:calc(${l.x * k - d / 2}px + var(--sa-${dir ? "d" : "e"}));${l.alto ? "top" : "bottom"}:calc(${l.y * k - d / 2}px + var(--sa-${l.alto ? "c" : "b"}))` }, ic(ICONES[id]), h("span", { class: "vaga-nome" }, nome));
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        sel = id;
        for (const x of palco.children) x.classList.toggle("escolhido", x === el);
        el.setPointerCapture(e.pointerId);
        const x0 = e.clientX, y0 = e.clientY, q = lugar(id, fug);
        const mover = (m: PointerEvent): void => {
          const dx = (m.clientX - x0) / k, dy = (m.clientY - y0) / k;
          const meia = d / 2 / k;
          const x = Math.max(meia + 2, Math.min(innerWidth / k - meia - 2, q.x + (dir ? -dx : dx)));
          const y = Math.max(meia + 2, Math.min(innerHeight / k - meia - 2, q.y + (q.alto ? dy : -dy)));
          prefs.botoes[chaveDe(id)] = { x: Math.round(x), y: Math.round(y), e: q.e };
          el.style[dir ? "right" : "left"] = `calc(${x * k - d / 2}px + var(--sa-${dir ? "d" : "e"}))`;
          el.style[q.alto ? "top" : "bottom"] = `calc(${y * k - d / 2}px + var(--sa-${q.alto ? "c" : "b"}))`;
        };
        const fim = (): void => {
          el.removeEventListener("pointermove", mover);
          el.removeEventListener("pointerup", fim);
          el.removeEventListener("pointercancel", fim);
        };
        el.addEventListener("pointermove", mover);
        el.addEventListener("pointerup", fim);
        el.addEventListener("pointercancel", fim);
      });
      return el;
    }));
  };
  const tamanho = (f: number): void => {
    const l = lugar(sel, fug), p = padraoDe(sel, fug);
    const e = Math.max(56 / p.d, Math.min(1.7, l.e * f));
    prefs.botoes[chaveDe(sel)] = { x: l.x, y: l.y, e: Math.round(e * 100) / 100 };
    desenhar();
  };
  const el = h("div", {}, palco, h("div", { class: "ed-barra" }, h("p", {}, T.editor.titulo),
    opcoes<boolean>(T.lado.titulo, [{ v: true, t: T.lado.fugitivo }, { v: false, t: T.lado.policia }], fug, (v) => { fug = v; sel = v ? "nitro" : "u0"; desenhar(); }),
    h("div", { class: "ed-bts" }, botao(T.editor.menor, () => tamanho(1 / 1.12)), botao(T.editor.maior, () => tamanho(1.12)), botao(T.editor.padrao, () => { prefs.botoes = {}; desenhar(); }, { icone: "refazer" }), botao(T.editor.salvar, () => { salvarPrefs(); volta(); }, { classe: "forte", icone: "certo" }))));
  return { nome: "editor", el, arrumar: desenhar, voltar: () => { salvarPrefs(); volta(); } };
}
