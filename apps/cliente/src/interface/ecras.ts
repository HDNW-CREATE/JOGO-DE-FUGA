import { B, FUNCOES, limparApelido, type LadoDesejado, type Modo, type MsgResultado, type Nivel } from "@fuga/regras";
import { CFG, coresCarro, nomesCores } from "../config.ts";
import { prefs, progresso, salvarPrefs, salvarProgresso } from "../guardar.ts";
import { PRECOS, comprar, desafiosDoDia, tenho, verDesafio } from "../jogo/progresso.ts";
import type { Visual } from "../render/carros.ts";
import { T, com, numero, relogio } from "../textos/texto.ts";
import { botao, h, ic } from "./dom.ts";
import { ICONE_FUNCAO } from "./icones.ts";
import { IMG_CUPE, cabeca, carro, opcoes } from "./pecas.ts";
import type { Tela } from "./telas.ts";

/** O que as telas pedem ao aplicativo. */
export interface AppUI {
  readonly celular: boolean;
  readonly temServidor: boolean;
  irMenu(): void;
  irLado(): void;
  irGaragem(): void;
  irFuncoes(volta: () => void): void;
  irOnline(codigo?: string): void;
  irRanking(): void;
  irConfig(volta: () => void): void;
  jogarSolo(modo: "fuga" | "patrulha", nivel: Nivel): void;
  treinar(): void;
  rapida(modo: Modo, lado: LadoDesejado): Promise<void>;
  criarSala(modo: Modo, lado: LadoDesejado): Promise<void>;
  entrarSala(codigo: string, lado: LadoDesejado): Promise<void>;
  aplicarPrefs(): void;
  /** o carro da vitrine muda junto com a garagem */
  mostrarVisual(v: Visual): void;
  /** garagem: mostra o carro andando ou só a estrada */
  verCarro(sim: boolean): void;
  telaCheia(): void;
}

const iphone = (): boolean => /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const instalado = (): boolean => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

export function placaNome(): HTMLElement {
  return h("div", { class: "placa-nome" }, h("span", { class: "km" }, "BR", h("b", {}, "014")), h("div", {}, h("h1", {}, CFG.nome), h("p", {}, CFG.subtitulo)));
}

// ------------------------------------------------------------------ menu principal
export function telaMenu(app: AppUI): Tela {
  const item = (t: string, icone: string, f: () => void, classe = "", desligado = false): HTMLElement => botao(t, f, { icone, classe: "placa-menu " + classe, desligado });
  const jogar = item(T.menu.jogar, "jogar", () => app.irLado(), "forte");
  jogar.dataset["foco"] = "";
  const lista = h("nav", { class: "menu-lista" },
    jogar,
    item(T.menu.online, "pessoas", () => app.irOnline(), "forte", !app.temServidor),
    item(T.menu.treino, "treino", () => app.treinar(), progresso.treinou ? "" : "destaque"),
    item(T.menu.garagem, "garagem", () => app.irGaragem()),
    item(T.menu.funcoes, "sirene", () => app.irFuncoes(() => app.irMenu())),
    item(T.menu.ranking, "trofeu", () => app.irRanking()),
    item(T.menu.config, "ajustes", () => app.irConfig(() => app.irMenu())),
  );
  const des = h("section", { class: "desafios" }, h("h2", {}, T.menu.desafios));
  for (const d of desafiosDoDia()) {
    const v = verDesafio(d);
    des.append(h("div", { class: "desafio" + (v.ganhou ? " ganho" : ""), style: `--p:${v.feito / v.meta}` },
      h("span", { class: "des-t" }, v.texto),
      h("span", { class: "des-n" }, v.ganhou ? ic("certo") : null, v.ganhou ? T.menu.desafioFeito : `${v.feito}/${v.meta}`),
      h("span", { class: "des-p" }, com(T.desafios.premio, { n: v.premio })),
      h("i")));
  }
  const nota = !app.temServidor ? T.menu.semServidor : !progresso.treinou ? T.menu.primeira : app.celular && iphone() && !instalado() ? T.menu.instalar : "";
  const podeCheia = !!document.documentElement.requestFullscreen && !instalado();
  const el = h("div", {},
    h("div", { class: "menu-esq" }, placaNome(), lista, nota ? h("p", { class: "nota" }, nota) : null),
    h("div", { class: "menu-dir" }, carro(IMG_CUPE[progresso.visual.cor] ?? IMG_CUPE[0]!, "heroi"), des),
    h("div", { class: "canto" }, h("span", { class: "fichas" }, ic("ficha"), numero(progresso.fichas)), podeCheia ? botao("", () => app.telaCheia(), { icone: "telaCheia", classe: "redondo", dica: T.menu.telaCheia }) : null));
  return { nome: "menu", el };
}

// ------------------------------------------------------------------ escolha de lado
export function telaLado(app: AppUI): Tela {
  const cartao = (lado: "fugitivo" | "policia", img: string, texto: string, resumo: string, modo: "fuga" | "patrulha"): HTMLElement =>
    h("button", { class: "lado l-" + lado, type: "button", onclick: () => app.jogarSolo(modo, prefs.nivel) },
      carro(img), h("div", { class: "lado-t" }, h("h2", {}, T.lado[lado]), h("p", {}, texto), h("small", {}, resumo)), h("span", { class: "bt forte falso" }, ic("jogar"), h("span", { class: "bt-t" }, T.lado.comecar)));
  const dica = h("p", { class: "nota" });
  const textos: Record<Nivel, string> = { facil: T.lado.facilTexto, normal: T.lado.normalTexto, dificil: T.lado.dificilTexto };
  dica.textContent = textos[prefs.nivel];
  const f = cartao("fugitivo", IMG_CUPE[progresso.visual.cor] ?? IMG_CUPE[0]!, T.lado.fugTexto, T.lado.contra, "fuga");
  f.dataset["foco"] = "";
  const el = h("div", {}, cabeca(T.lado.titulo, () => app.irMenu()),
    h("div", { class: "lados" }, f, cartao("policia", "viatura", T.lado.polTexto, T.lado.comEquipe, "patrulha")),
    h("div", { class: "rodape" }, h("span", { class: "rot" }, T.lado.nivel),
      opcoes<Nivel>(T.lado.nivel, [{ v: "facil", t: T.lado.facil }, { v: "normal", t: T.lado.normal }, { v: "dificil", t: T.lado.dificil }], prefs.nivel, (v) => {
        prefs.nivel = v;
        dica.textContent = textos[v];
        salvarPrefs();
      }), dica, botao(T.menu.funcoes, () => app.irFuncoes(() => app.irLado()), { icone: "sirene" })));
  return { nome: "lado", el, voltar: () => app.irMenu() };
}

// ------------------------------------------------------------------ garagem
const TINTAS_FAIXA = ["#2c2f33", "#f1efe6", "#f2b916", "#c4231d", "#12805a", "transparent"];
const TINTAS_RODA = ["#17191b", "#c4231d", "#f1efe6", "#12805a", "#f2b916"];
const TINTAS_RASTRO = ["#58b6ff", "#ff8a2b", "#4fe08a", "#b98cff", "#ffd257"];
export function telaGaragem(app: AppUI): Tela {
  const saldo = h("span", { class: "fichas" }, ic("ficha"), numero(progresso.fichas));
  const foto = carro(IMG_CUPE[progresso.visual.cor]!, "heroi");
  const teste: Visual = { ...progresso.visual };
  const acao = h("div", { class: "acao" });
  const corpo = h("div", { class: "gar-corpo" });
  let aba: keyof Visual = "cor";
  const nomes: Record<keyof Visual, string[]> = { cor: nomesCores().map((n) => n[0]!.toUpperCase() + n.slice(1)), faixa: T.garagem.faixas, roda: T.garagem.rodas, rastro: T.garagem.rastros, adesivo: T.garagem.adesivos };
  const tinta = (t: keyof Visual, i: number): string => (t === "cor" ? coresCarro()[i]! : t === "faixa" ? TINTAS_FAIXA[i]! : t === "roda" ? TINTAS_RODA[i]! : t === "rastro" ? TINTAS_RASTRO[i]! : "");
  const adesivos = ["fechar", "estrela", "turbo", "divisa", "ficha", "p-curva"];
  const desenharAcao = (): void => {
    const i = teste[aba], livre = tenho(aba, i), usando = progresso.visual[aba] === i, preco = PRECOS[aba][i] ?? 0;
    acao.replaceChildren(h("strong", {}, nomes[aba][i] ?? ""),
      usando ? h("span", { class: "usando" }, ic("certo"), T.garagem.usando)
        : livre ? botao(T.garagem.usar, () => { progresso.visual[aba] = i; salvarProgresso(); desenhar(); }, { classe: "forte", icone: "certo" })
        : progresso.fichas >= preco ? botao(`${T.garagem.comprar} (${preco})`, () => {
          if (comprar(aba, i)) {
            progresso.visual[aba] = i;
            salvarProgresso();
            saldo.lastChild!.textContent = numero(progresso.fichas);
            desenhar();
          }
        }, { classe: "forte", icone: "ficha" })
        : h("span", { class: "falta" }, ic("cadeado"), `${T.garagem.falta} ${preco - progresso.fichas} ${T.geral.fichas}`));
  };
  const lugar = h("div", { class: "gar-foto" }, foto);
  const desenhar = (): void => {
    // a cor aparece na foto; o resto é visto no carro andando
    lugar.classList.toggle("some", aba !== "cor");
    app.verCarro(aba !== "cor");
    corpo.replaceChildren(...nomes[aba].map((n, i) => {
      const b = h("button", { type: "button", class: "amostra", "aria-pressed": String(teste[aba] === i), "aria-label": n },
        h("span", { class: "tinta" + (aba === "faixa" && i === 5 ? " nada" : ""), style: `--c:${tinta(aba, i)}` }, aba === "adesivo" ? ic(adesivos[i]!) : null),
        h("span", { class: "am-n" }, n),
        h("span", { class: "am-p" }, progresso.visual[aba] === i ? ic("certo") : tenho(aba, i) ? "" : ic("ficha"), progresso.visual[aba] === i || tenho(aba, i) ? "" : String(PRECOS[aba][i])));
      b.addEventListener("click", () => {
        teste[aba] = i;
        if (aba === "cor") foto.src = `img/carros/${IMG_CUPE[i]}.webp`;
        app.mostrarVisual({ ...teste });
        desenhar();
        (corpo.children[i] as HTMLElement).focus();
      });
      return b;
    }));
    desenharAcao();
  };
  const abas = opcoes<keyof Visual>(T.garagem.titulo, (["cor", "faixa", "roda", "rastro", "adesivo"] as const).map((a) => ({ v: a, t: T.garagem[a] })), aba, (v) => {
    aba = v;
    desenhar();
  });
  desenhar();
  const el = h("div", {}, cabeca(T.garagem.titulo, () => app.irMenu(), saldo), lugar, h("div", { class: "gar-painel" }, abas, corpo, acao, h("p", { class: "nota" }, T.garagem.so)));
  return { nome: "garagem", el, voltar: () => app.irMenu(), aoFechar: () => app.mostrarVisual(progresso.visual) };
}

// ------------------------------------------------------------------ escolha das 4 funções
export function telaFuncoes(app: AppUI, volta: () => void): Tela {
  const grade = h("div", { class: "fun-grade" }), info = h("aside", { class: "fun-info" }), escolhidas = h("div", { class: "fun-esc" });
  let vista = progresso.funcoes[0] ?? 0;
  const aviso = h("p", { class: "nota" }, T.funcoes.ajuda);
  const desenhar = (): void => {
    const f = B.funcoes[FUNCOES[vista]!], tem = progresso.funcoes.includes(vista);
    info.replaceChildren(h("h2", {}, ic(ICONE_FUNCAO[vista]!), T.funcoes.nomes[vista]!), h("p", {}, T.funcoes.textos[vista]!),
      h("div", { class: "fun-dados" }, h("span", {}, h("b", {}, String(f.energia)), T.funcoes.energia), h("span", {}, h("b", {}, `${f.recarga} s`), T.funcoes.recarga)),
      h("p", { class: "escapa" }, h("small", {}, T.funcoes.escapa), T.funcoes.escapes[vista]!), aviso);
    escolhidas.replaceChildren(h("span", { class: "rot" }, `${T.funcoes.escolhidas} ${progresso.funcoes.length}/4`), ...[0, 1, 2, 3].map((i) => {
      const q = progresso.funcoes[i];
      return h("span", { class: "vaga placa mini" + (q === undefined ? " vazia" : " pronta") }, q === undefined ? null : ic(ICONE_FUNCAO[q]!), h("kbd", {}, String(i + 1)));
    }), botao(T.funcoes.salvar, volta, { classe: "forte", icone: "certo", desligado: progresso.funcoes.length !== 4 }));
    [...grade.children].forEach((b, i) => {
      b.setAttribute("aria-pressed", String(progresso.funcoes.includes(i)));
      b.classList.toggle("vista", i === vista);
    });
    void tem;
  };
  FUNCOES.forEach((_, i) => {
    const b = h("button", { type: "button", class: "fun" }, ic(ICONE_FUNCAO[i]!), h("span", {}, T.funcoes.nomes[i]!), ic("certo", "marca"));
    b.addEventListener("focus", () => { vista = i; desenhar(); });
    b.addEventListener("click", () => {
      vista = i;
      const p = progresso.funcoes.indexOf(i);
      aviso.textContent = T.funcoes.ajuda;
      if (p >= 0) progresso.funcoes.splice(p, 1);
      else if (progresso.funcoes.length < 4) progresso.funcoes.push(i);
      else aviso.textContent = T.funcoes.trocar;
      if (progresso.funcoes.length === 4) salvarProgresso();
      desenhar();
    });
    grade.append(b);
  });
  desenhar();
  const sair = (): void => {
    // saiu sem completar: preenche com as primeiras livres
    for (let i = 0; progresso.funcoes.length < 4; i++) if (!progresso.funcoes.includes(i)) progresso.funcoes.push(i);
    salvarProgresso();
    volta();
  };
  return { nome: "funcoes", el: h("div", {}, cabeca(T.funcoes.titulo, sair), h("div", { class: "fun-corpo" }, grade, info), escolhidas), voltar: sair };
}

// ------------------------------------------------------------------ ranking
interface LinhaRank { apelido: string; lado: string; pontos: number; tempo: number; distancia: number; resultado: string }
export function telaRanking(app: AppUI): Tela {
  const corpo = h("div", { class: "tabela rolagem", tabindex: "0" });
  const abrir = async (lado: "fugitivo" | "policia"): Promise<void> => {
    if (!app.temServidor) {
      corpo.replaceChildren(h("p", { class: "vazio" }, T.ranking.sem));
      return;
    }
    corpo.replaceChildren(h("p", { class: "vazio" }, "…"));
    try {
      const d = (await (await fetch(`api/ranking?lado=${lado}`, { cache: "no-store" })).json()) as { lista: LinhaRank[] };
      if (!d.lista.length) {
        corpo.replaceChildren(h("p", { class: "vazio" }, T.ranking.vazio));
        return;
      }
      corpo.replaceChildren(h("div", { class: "tl cab" }, ...["", T.ranking.nome, T.ranking.pontos, T.ranking.tempo, T.ranking.distancia, T.ranking.resultado].map((t) => h("span", {}, t))),
        ...d.lista.map((l, i) => h("div", { class: "tl" }, h("b", {}, `${i + 1}º`), h("span", {}, l.apelido), h("span", {}, numero(l.pontos)), h("span", {}, relogio(l.tempo)), h("span", {}, `${numero(l.distancia / 1000, 1)} ${T.geral.km}`), h("span", {}, l.resultado === "venceu" ? T.ranking.venceu : T.ranking.perdeu))));
    } catch {
      corpo.replaceChildren(h("p", { class: "vazio" }, T.ranking.sem));
    }
  };
  void abrir("fugitivo");
  const meu = (t: string, v: number): HTMLElement => h("div", {}, h("b", {}, numero(v)), h("span", {}, t));
  const el = h("div", {}, cabeca(T.ranking.titulo, () => app.irMenu(), opcoes<"fugitivo" | "policia">(T.ranking.titulo, [{ v: "fugitivo", t: T.lado.fugitivo }, { v: "policia", t: T.lado.policia }], "fugitivo", (v) => void abrir(v))), corpo,
    h("div", { class: "meus" }, h("span", { class: "rot" }, T.ranking.meus), meu(T.lado.fugitivo, progresso.melhorFugitivo), meu(T.lado.policia, progresso.melhorPolicia), meu(T.ranking.corridas, progresso.corridas), meu(T.ranking.vitorias, progresso.vitorias)));
  return { nome: "ranking", el, voltar: () => app.irMenu() };
}

// ------------------------------------------------------------------ pausa e resultado
export function telaPausa(o: { online: boolean; continuar: () => void; recomecar: (() => void) | null; config: () => void; sair: () => void }): Tela {
  const c = botao(T.pausa.continuar, o.continuar, { classe: "forte placa-menu", icone: "jogar" });
  c.dataset["foco"] = "";
  const el = h("div", {}, h("div", { class: "caixa" }, h("h1", {}, T.pausa.titulo), o.online ? h("p", { class: "nota" }, T.pausa.online) : null, c,
    o.recomecar ? botao(T.pausa.recomecar, o.recomecar, { icone: "refazer", classe: "placa-menu" }) : null,
    botao(T.pausa.config, o.config, { icone: "ajustes", classe: "placa-menu" }), botao(T.pausa.sair, o.sair, { icone: "fechar", classe: "placa-menu" })));
  return { nome: "pausa", el, voltar: o.continuar };
}

export interface DadosResultado {
  r: MsgResultado; euId: number; meuLado: "fugitivo" | "policia"; minhaSessao: string; fichas: number; completos: string[]; recorde: boolean; treino: boolean; online: boolean;
  deNovo: (() => void) | null; trocar: (() => void) | null; revanche: (() => void) | null; menu: () => void;
}
export function telaResultado(d: DadosResultado): Tela {
  const { r } = d;
  const meu = r.linhas.find((l) => l.veiculo === d.euId);
  // duelo: depois da segunda corrida, vence quem somou mais pontos nas duas
  const rival = r.ultima && r.rodada === 2 ? r.linhas.find((l) => l.veiculo !== d.euId) : undefined;
  const saldo = rival && meu ? meu.total - rival.total : 0;
  const venceu = rival ? saldo > 0 : r.vencedor === d.meuLado;
  const titulo = d.treino ? T.treino.fim : rival && saldo === 0 ? T.resultado.empate : venceu ? T.resultado.venceu : T.resultado.perdeu;
  const frase = d.treino ? T.treino.fimTexto : rival && meu ? com(T.resultado.soma, { a: numero(meu.total), b: numero(rival.total) }) : (T.resultado.motivos as Record<string, string>)[r.motivo] ?? "";
  const numeros = h("div", { class: "res-num" },
    ...([[T.resultado.tempo, relogio(r.tempo)], [T.resultado.distancia, `${numero(r.distancia / 1000, 1)} ${T.geral.km}`], [T.resultado.pontos, numero(meu?.pontos ?? 0)], [T.resultado.fichas, `+${d.fichas}`]] as const).map(([t, v]) => h("div", {}, h("b", {}, v), h("span", {}, t))));
  const placar = h("div", { class: "tabela" }, ...r.linhas.map((l, i) => h("div", { class: "tl curta" + (l.veiculo === d.euId ? " eu" : "") }, h("b", {}, `${i + 1}º`), h("span", {}, l.apelido, l.robo ? h("small", {}, ` (${T.geral.robo.toLowerCase()})`) : null), h("span", {}, T.lado[l.lado]), h("span", {}, numero(l.total)))));
  const bs = h("div", { class: "res-bts" });
  if (d.treino) bs.append(botao(T.lado.titulo, () => d.trocar?.(), { classe: "forte", icone: "jogar" }));
  if (d.revanche) {
    const b = botao(T.resultado.revanche, () => {
      d.revanche!();
      b.disabled = true;
      b.querySelector(".bt-t")!.textContent = T.resultado.esperandoRev;
    }, { classe: "forte", icone: "refazer" });
    bs.append(b);
  }
  if (d.deNovo) bs.append(botao(d.treino ? T.treino.deNovo : T.resultado.deNovo, d.deNovo, { classe: d.treino ? "" : "forte", icone: "refazer" }));
  if (d.trocar && !d.treino) bs.append(botao(T.resultado.trocar, d.trocar, { icone: "sirene" }));
  bs.append(botao(T.resultado.menu, d.menu, { icone: "voltar" }));
  (bs.firstElementChild as HTMLElement).dataset["foco"] = "";
  const el = h("div", { class: venceu || d.treino ? "venceu" : "perdeu" },
    h("div", { class: "res-foto" }, carro(d.meuLado === "policia" ? "viatura" : IMG_CUPE[progresso.visual.cor]!, "heroi")),
    h("div", { class: "res-corpo" }, h("div", { class: "res-placa" }, h("h1", {}, titulo), h("p", {}, frase)),
      d.recorde ? h("p", { class: "recorde" }, ic("trofeu"), T.resultado.recorde) : null,
      numeros, r.linhas.length > 1 ? placar : null,
      ...d.completos.map((c) => h("p", { class: "recorde" }, ic("certo"), `${T.ajuda.ficha}: ${c}`)),
      !r.ultima ? h("p", { class: "nota" }, T.resultado.rodada2) : bs));
  return { nome: "resultado", el, voltar: d.menu };
}

// ------------------------------------------------------------------ online: criar ou entrar
export function telaOnline(app: AppUI, codigo = "", erro = ""): Tela {
  let modo: Modo = "operacao", lado: LadoDesejado = "tanto", ocupado = false;
  const nome = h("input", { type: "text", maxlength: "14", autocomplete: "off", spellcheck: "false", id: "apelido", enterkeyhint: "done" });
  nome.value = prefs.apelido || `Piloto${100 + Math.floor(Math.random() * 900)}`;
  const cod = h("input", { type: "text", maxlength: "5", autocomplete: "off", spellcheck: "false", autocapitalize: "characters", id: "codigo", class: "codigo", enterkeyhint: "go" });
  cod.value = codigo;
  const msg = h("p", { class: "nota erro", role: "alert" }, erro);
  const fazer = async (f: () => Promise<void>): Promise<void> => {
    if (ocupado) return;
    ocupado = true;
    prefs.apelido = limparApelido(nome.value);
    nome.value = prefs.apelido;
    salvarPrefs();
    msg.textContent = T.sala.conectando;
    msg.classList.remove("erro");
    try {
      await f();
    } catch (e) {
      msg.classList.add("erro");
      const c = (e as { code?: number }).code;
      const t = String((e as Error)?.message ?? "");
      msg.textContent = c === 4212 || /not found/i.test(t) ? T.sala.naoAchou : /locked|full|cheia|comec/i.test(t) || c === 4213 || c === 4215 ? T.sala.cheia : T.sala.falhou;
    }
    ocupado = false;
  };
  const entrar = (): void => void fazer(() => app.entrarSala(cod.value.trim().toUpperCase(), lado));
  cod.addEventListener("input", () => { cod.value = cod.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); });
  cod.addEventListener("keydown", (e) => { if (e.key === "Enter" && cod.value.length === 5) entrar(); });
  const rap = h("button", { type: "button", class: "cartao forte", onclick: () => void fazer(() => app.rapida(modo, lado)) }, ic("jogar"), h("h2", {}, T.sala.rapida), h("p", {}, T.sala.rapidaTexto));
  const cri = h("button", { type: "button", class: "cartao", onclick: () => void fazer(() => app.criarSala(modo, lado)) }, ic("qr"), h("h2", {}, T.sala.criar), h("p", {}, T.sala.criarTexto));
  (codigo ? cod : rap).dataset["foco"] = "";
  const el = h("div", {}, cabeca(T.sala.titulo, () => app.irMenu()),
    h("div", { class: "on-corpo" },
      h("div", { class: "on-op" },
        h("div", { class: "campo" }, h("label", { for: "apelido" }, T.sala.apelido), nome, h("small", {}, T.sala.apelidoDica)),
        h("div", { class: "campo" }, h("span", { class: "rot" }, T.sala.modo), opcoes<Modo>(T.sala.modo, [{ v: "operacao", t: T.sala.operacao }, { v: "duelo", t: T.sala.duelo }], modo, (v) => {
          modo = v;
          txt.textContent = v === "duelo" ? T.sala.dueloTexto : T.sala.operacaoTexto;
        })),
        h("div", { class: "campo" }, h("span", { class: "rot" }, T.sala.desejo), opcoes<LadoDesejado>(T.sala.desejo, [{ v: "tanto", t: T.sala.tanto }, { v: "fugitivo", t: T.lado.fugitivo }, { v: "policia", t: T.lado.policia }], lado, (v) => { lado = v; }))),
      h("div", { class: "on-acoes" }, rap, cri, h("div", { class: "cartao entrar" }, h("label", { for: "codigo" }, h("h2", {}, T.sala.entrar)), h("div", { class: "cod-linha" }, cod, botao(T.sala.entrar.split(" ")[0]!, entrar, { classe: "forte" }))))),
    msg);
  const txt = h("small", {}, T.sala.operacaoTexto);
  el.querySelectorAll(".campo")[1]!.append(txt);
  return { nome: "online", el, voltar: () => app.irMenu() };
}
