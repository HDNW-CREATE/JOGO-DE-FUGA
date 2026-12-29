import { PADRAO, podeGuardar, prefs, restaurarPrefs, salvarPrefs, type Preferencias } from "../guardar.ts";
import { ACOES, TECLAS_PADRAO, nomeTecla, type Acao } from "../entrada/teclado.ts";
import type { Entrada } from "../entrada/entrada.ts";
import { T } from "../textos/texto.ts";
import { botao, h, ic } from "./dom.ts";
import { cabeca, chave, linha, opcoes, regua } from "./pecas.ts";
import type { Tela, Telas } from "./telas.ts";

export interface OpAjustes { telas: Telas; entrada: Entrada; celular: boolean; volta: () => void; aplicar: () => void; editar: () => void; volume: () => void }
type Aba = "controles" | "tela" | "som" | "conforto";
let ultima: Aba = "controles";
const pct = (v: number): string => `${Math.round(v * 100)}%`;

export function telaAjustes(o: OpAjustes): Tela {
  const C = T.config, corpo = h("div", { class: "ajustes rolagem" });
  let quadro = 0;
  const por = <K extends keyof Preferencias>(k: K) => (v: Preferencias[K]): void => {
    prefs[k] = v;
    salvarPrefs();
    o.aplicar();
  };
  const barra = h("div", { class: "teste-barra" }, h("i"));
  const aviso = h("p", { class: "nota erro", role: "alert" });

  const teclas = (): HTMLElement => {
    const g = h("div", { class: "teclas" });
    for (const a of ACOES) {
      const bs = [0, 1].map((n) => {
        const b = h("button", { type: "button", class: "tecla", "aria-label": `${C.acoes[a]} ${n + 1}` }, h("kbd", {}, nomeTecla(prefs.teclas[a][n])));
        b.addEventListener("click", () => {
          o.telas.presa = true;
          b.classList.add("ouvindo");
          b.firstChild!.textContent = C.aperte;
          const ouvir = (e: KeyboardEvent): void => {
            e.preventDefault();
            e.stopImmediatePropagation();
            removeEventListener("keydown", ouvir, true);
            // a tecla nova sai de qualquer outra ação que a usava
            const novo = structuredClone(prefs.teclas);
            for (const x of ACOES) novo[x] = novo[x].filter((c) => c !== e.code);
            const l = novo[a];
            l[Math.min(n, l.length)] = e.code;
            // nenhuma ação importante pode ficar sem tecla
            for (const x of ACOES) if (!novo[x].length) novo[x] = TECLAS_PADRAO[x].filter((c) => !ACOES.some((y) => y !== x && novo[y].includes(c)));
            prefs.teclas = novo;
            salvarPrefs();
            o.aplicar();
            setTimeout(() => { o.telas.presa = false; }, 0);
            mostrar("controles");
          };
          addEventListener("keydown", ouvir, true);
        });
        return b;
      });
      g.append(h("span", {}, C.acoes[a as Acao]), ...bs);
    }
    return g;
  };

  const mostrar = (a: Aba): void => {
    ultima = a;
    cancelAnimationFrame(quadro);
    const p = prefs;
    const f: Node[] = [];
    if (a === "controles") {
      f.push(linha(C.layout, opcoes(C.layout, [{ v: "auto", t: C.auto }, { v: "pc", t: C.pc, icone: "pc" }, { v: "celular", t: C.celular, icone: "celular" }] as const as { v: Preferencias["layout"]; t: string; icone?: string }[], p.layout, por("layout"))));
      if (o.celular) {
        const txt: Record<Preferencias["direcao"], string> = { volante: C.volanteTexto, lados: C.ladosTexto, inclinacao: C.inclinacaoTexto };
        const l = linha(C.direcao, opcoes(C.direcao, [{ v: "volante", t: C.volante, icone: "volante" }, { v: "lados", t: C.lados, icone: "lados" }, { v: "inclinacao", t: C.inclinacao, icone: "girar" }] as { v: Preferencias["direcao"]; t: string; icone?: string }[], p.direcao, (v) => {
          aviso.textContent = "";
          if (v === "inclinacao") {
            // o iPhone só dá permissão logo depois de um toque
            void o.entrada.inclinacao.ligar().then((ok) => {
              if (!ok) {
                aviso.textContent = C.semInclinacao;
                por("direcao")("volante");
              } else por("direcao")("inclinacao");
              const t = aviso.textContent;
              mostrar("controles");
              aviso.textContent = t;
            });
            return;
          }
          por("direcao")(v);
          mostrar("controles");
        }), txt[p.direcao]);
        l.classList.add("larga");
        f.push(l, aviso);
        if (p.direcao === "inclinacao") f.push(regua(C.sens, p.sensInclinacao, 0.5, 2, 0.05, pct, por("sensInclinacao")), linha(C.calibrar, botao(C.calibrar, () => { por("zeroInclinacao")(o.entrada.inclinacao.graus); }, { icone: "certo" })));
        else f.push(regua(C.sens, p.sensibilidade, 0.6, 1.8, 0.05, pct, por("sensibilidade")));
        const area = h("div", { class: "teste-area" }, h("span", {}, C.testar), barra);
        f.push(area);
        let x0 = 0, v = 0, id = -1;
        area.addEventListener("pointerdown", (e) => { id = e.pointerId; x0 = e.clientX; area.setPointerCapture(id); const r = area.getBoundingClientRect(); if (prefs.direcao === "lados") v = e.clientX < r.left + r.width / 2 ? -1 : 1; });
        area.addEventListener("pointermove", (e) => { if (e.pointerId === id && prefs.direcao !== "lados") v = Math.max(-1, Math.min(1, ((e.clientX - x0) / 62) * prefs.sensibilidade)); });
        const solta = (): void => { id = -1; v = 0; };
        area.addEventListener("pointerup", solta);
        area.addEventListener("pointercancel", solta);
        const passo = (): void => {
          const q = prefs.direcao === "inclinacao" && o.entrada.inclinacao.ativa ? o.entrada.inclinacao.volante(prefs.zeroInclinacao, prefs.sensInclinacao) : v;
          (barra.firstChild as HTMLElement).style.transform = `translateX(${q * 100}%)`;
          quadro = requestAnimationFrame(passo);
        };
        passo();
        f.push(chave(C.ajuda, p.ajuda, por("ajuda")), chave(C.canhoto, p.canhoto, por("canhoto")), chave(C.vibrar, p.vibrar, por("vibrar")), linha(C.editar, botao(C.abrirEditor, o.editar, { icone: "mover" })));
      } else {
        f.push(chave(C.autoAcel, p.autoAcelerarPC, por("autoAcelerarPC")), h("div", { class: "linha larga" }, h("div", { class: "linha-t" }, h("span", {}, C.teclas)), teclas(), botao(C.restaurar, () => { por("teclas")(structuredClone(TECLAS_PADRAO)); mostrar("controles"); }, { icone: "refazer" })));
        f.push(h("div", { class: "linha larga" }, h("div", { class: "linha-t" }, ic("controle"), h("span", {}, `${C.controle}: ${o.entrada.controle.ligado ? C.controleSim : C.controleNao}`), h("small", {}, C.controleTexto))), chave(C.vibrar, p.vibrar, por("vibrar")));
      }
    } else if (a === "tela") {
      f.push(linha(C.camera, opcoes(C.camera, [{ v: "perto", t: C.perto }, { v: "normal", t: C.normal }, { v: "longe", t: C.longe }] as { v: Preferencias["camera"]; t: string }[], p.camera, por("camera"))),
        linha(C.qualidade, opcoes(C.qualidade, [{ v: "auto", t: C.auto }, { v: "alta", t: C.alta }, { v: "media", t: C.media }, { v: "baixa", t: C.baixa }] as { v: Preferencias["qualidade"]; t: string }[], p.qualidade, por("qualidade"))),
        regua(C.escala, p.escala, 0.8, 1.4, 0.05, pct, por("escala")), chave(C.fps, p.mostrarFps, por("mostrarFps")));
    } else if (a === "som") {
      const vol = (k: "volGeral" | "volMusica" | "volEfeitos" | "volSirene", t: string, i: string): HTMLElement => regua(t, p[k], 0, 1, 0.05, pct, (v) => { prefs[k] = v; salvarPrefs(); o.volume(); }, i);
      f.push(vol("volGeral", C.geral, "som"), vol("volMusica", C.musica, "musica"), vol("volEfeitos", C.efeitos, "velocidade"), vol("volSirene", C.sirene, "sirene"));
    } else {
      f.push(chave(C.tremor, p.tremor, por("tremor")), linha(C.menosMov, opcoes(C.menosMov, [{ v: "auto", t: C.seguir }, { v: "sim", t: T.geral.ligado }, { v: "nao", t: T.geral.desligado }] as { v: Preferencias["menosMovimento"]; t: string }[], p.menosMovimento, por("menosMovimento")), C.menosMovTexto),
        chave(C.sireneFixa, p.sireneFixa, por("sireneFixa")), chave(C.daltonico, p.daltonico, por("daltonico"), C.daltonicoTexto), regua(C.escala, p.escala, 0.8, 1.4, 0.05, pct, por("escala")));
    }
    if (!podeGuardar) f.push(h("p", { class: "nota" }, C.naoSalva));
    f.push(h("div", { class: "linha" }, h("span"), botao(C.restaurar, () => { restaurarPrefs(); o.aplicar(); o.volume(); mostrar(a); }, { icone: "refazer" })));
    corpo.replaceChildren(...f);
  };
  void PADRAO;
  const abas = opcoes<Aba>(C.titulo, [{ v: "controles", t: C.abas.controles, icone: o.celular ? "volante" : "controle" }, { v: "tela", t: C.abas.tela, icone: "camera" }, { v: "som", t: C.abas.som, icone: "som" }, { v: "conforto", t: C.abas.conforto, icone: "certo" }], ultima, mostrar);
  mostrar(ultima);
  return { nome: "config", el: h("div", {}, cabeca(C.titulo, o.volta, abas), corpo), voltar: o.volta, aoFechar: () => cancelAnimationFrame(quadro) };
}
