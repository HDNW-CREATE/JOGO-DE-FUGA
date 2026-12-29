import QRCode from "qrcode";
import type { LadoDesejado } from "@fuga/regras";
import { progresso } from "../guardar.ts";
import type { Sala } from "../rede/sala.ts";
import { T } from "../textos/texto.ts";
import { botao, h, ic } from "./dom.ts";
import { cabeca, opcoes } from "./pecas.ts";
import type { Tela } from "./telas.ts";

/** Endereço que os amigos abrem. Em localhost, troca pelo endereço do Wi-Fi. */
async function linkDaSala(codigo: string): Promise<string> {
  let base = location.origin + location.pathname;
  if (/^(localhost|127\.|\[::1\])/.test(location.hostname)) {
    try {
      const { enderecos } = (await (await fetch("api/endereco", { cache: "no-store" })).json()) as { enderecos: string[] };
      if (enderecos[0]) base = enderecos[0] + location.pathname;
    } catch { /* fica com o endereço atual */ }
  }
  return `${base}?sala=${codigo}`;
}

export function telaEspera(sala: Sala, sair: () => void, funcoes: () => void): Tela & { mudou: () => void } {
  const lista = h("div", { class: "vagas-sala" }), info = h("p", { class: "nota", role: "status" });
  const convite = h("div", { class: "convite" });
  let link = "";
  const copiar = async (): Promise<void> => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(link);
      ok = true;
    } catch {
      // em endereço http a área de transferência é bloqueada: copia do jeito antigo
      const t = h("textarea", { class: "escondido" });
      t.value = link;
      document.body.append(t);
      t.select();
      try { ok = document.execCommand("copy"); } catch { /* sem cópia */ }
      t.remove();
    }
    if (ok) bCopiar.querySelector(".bt-t")!.textContent = T.sala.copiado;
  };
  const bCopiar = botao(T.sala.copiar, () => void copiar(), { icone: "copiar" });
  const pronto = botao(T.sala.pronto, () => sala.enviar("pronto", !sala.eu?.pronto), { classe: "forte", icone: "certo" });
  pronto.dataset["foco"] = "";
  const comecar = botao(T.sala.comecar, () => sala.enviar("comecar"), { icone: "jogar" });
  const lado = opcoes<LadoDesejado>(T.sala.desejo, [{ v: "tanto", t: T.sala.tanto }, { v: "fugitivo", t: T.lado.fugitivo }, { v: "policia", t: T.lado.policia }], sala.eu?.desejo ?? "tanto", (v) => sala.enviar("escolha", { lado: v, cor: progresso.visual.cor, funcoes: progresso.funcoes }));
  const topo = h("div", { class: "espera-cod" });
  let feito = false;
  const mudou = (): void => {
    const e = sala.estado;
    if (!e?.jogadores) return;
    if (!feito && e.codigo) {
      feito = true;
      if (e.privada) {
        topo.append(h("small", {}, T.sala.codigo), h("b", { class: "codigo-grande" }, e.codigo));
        void linkDaSala(e.codigo).then(async (l) => {
          link = l;
          const q = h("canvas", { "aria-label": T.sala.qr });
          await QRCode.toCanvas(q, l, { margin: 2, width: 240, color: { dark: "#14171a", light: "#f4f3ec" } });
          q.removeAttribute("style");
          convite.append(q, h("small", {}, T.sala.qr), h("code", {}, l));
          const comp = "share" in navigator && isSecureContext ? botao(T.sala.compartilhar, () => void navigator.share({ title: document.title, url: l }).catch(() => undefined), { icone: "pessoas" }) : null;
          convite.append(h("div", { class: "conv-bts" }, bCopiar, comp ?? ""));
        });
      } else topo.append(h("small", {}, T.sala.procurando), h("b", { class: "codigo-grande", "data-espera": "" }));
    }
    const vagas = e.modo === "duelo" ? 2 : 4, js = [...e.jogadores.values()];
    lista.replaceChildren(...Array.from({ length: vagas }, (_, i) => {
      const j = js[i];
      if (!j) return h("div", { class: "vaga-sala livre" }, ic("robo"), h("span", {}, T.sala.vaga));
      return h("div", { class: "vaga-sala" + (j.pronto ? " pronta" : "") }, ic(j.desejo === "policia" ? "sirene" : j.desejo === "fugitivo" ? "velocidade" : "pessoas"), h("span", {}, j.apelido, j.sessao === sala.minhaSessao ? h("small", {}, ` (${T.geral.voce})`) : j.sessao === e.dono && e.privada ? h("small", {}, ` (${T.sala.dono})`) : null), h("em", {}, j.pronto ? T.sala.prontos : T.sala.esperando));
    }));
    const esp = topo.querySelector("[data-espera]");
    if (esp) esp.textContent = `${Math.max(0, Math.ceil(e.espera))} s`;
    const eu = sala.eu;
    pronto.classList.toggle("ativo", !!eu?.pronto);
    pronto.hidden = !e.privada;
    comecar.hidden = !(e.privada && e.dono === sala.minhaSessao);
    info.textContent = e.privada ? (js.length < 2 ? T.sala.soVoce : T.sala.sorteio) : T.sala.completa;
  };
  mudou();
  const el = h("div", {}, cabeca(T.sala.espera, sair, topo), h("div", { class: "esp-corpo" }, h("div", { class: "esp-esq" }, lista, h("div", { class: "campo" }, h("span", { class: "rot" }, T.sala.desejo), lado), info), convite),
    h("div", { class: "rodape" }, pronto, comecar, botao(T.menu.funcoes, funcoes, { icone: "sirene" }), botao(T.sala.sair, sair, { icone: "fechar" })));
  return { nome: "espera", el, voltar: sair, mudou };
}
