import { B, FUNCOES, limitar, podeUsar, custo, recarga, type Evento, type Mundo, type Veiculo } from "@fuga/regras";
import type { Partida } from "../jogo/partida.ts";
import { prefs } from "../guardar.ts";
import { T, numero } from "../textos/texto.ts";
import { Campo, Liga, Prop, h, ic } from "./dom.ts";
import { ICONE_FUNCAO, ICONE_ITEM, icone } from "./icones.ts";

/** Um espaço de item ou função: ícone, nome curto, recarga e tecla. */
export class Vaga {
  readonly el: HTMLElement;
  private nome: Campo;
  private desenho: HTMLSpanElement;
  private falta: Campo;
  private enche: Prop;
  private vazia: Liga; private pronta: Liga; private semEnergia: Liga; private pisca: Liga;
  private codigo = -99;
  private vez = 0;
  private pode = 1;
  private recarregava = false;
  constructor(tag: "div" | "button", classe: string, readonly tecla: HTMLElement | null) {
    this.desenho = ic("nitro");
    const n = h("span", { class: "vaga-nome" });
    const f = h("span", { class: "vaga-falta" });
    const e = h("span", { class: "vaga-enche" });
    this.el = h(tag, { class: "vaga " + classe, ...(tag === "button" ? { type: "button" } : {}) }, e, this.desenho, f, n, tecla);
    this.nome = new Campo(n);
    this.falta = new Campo(f);
    this.enche = new Prop(e, "--p");
    this.vazia = new Liga(this.el, "vazia");
    this.pronta = new Liga(this.el, "pronta");
    this.semEnergia = new Liga(this.el, "sem-energia");
    this.pisca = new Liga(this.el, "usou");
  }
  private trocar(cod: number, icon: string, nome: string): void {
    if (cod === this.codigo) return;
    this.codigo = cod;
    this.desenho.innerHTML = icon ? icone(icon) : "";
    this.nome.texto(nome);
    this.el.setAttribute("aria-label", nome);
  }
  item(t: number, usando: number): void {
    this.trocar(t, ICONE_ITEM[t] ?? "", t ? T.itens.curtos[t]! : T.corrida.vazio);
    this.vazia.por(t === 0);
    this.pronta.por(t > 0);
    this.falta.texto("");
    this.enche.por(0);
    this.pisca.por(usando > 0);
  }
  funcao(m: Mundo, v: Veiculo, i: number): void {
    const f = [v.func0, v.func1, v.func2, v.func3][i]!, r = [v.rec0, v.rec1, v.rec2, v.rec3][i]!;
    this.trocar(100 + f, ICONE_FUNCAO[f]!, T.funcoes.curtos[f]!);
    // a regra completa é pesada: consulta umas 8 vezes por segundo
    if (this.vez-- <= 0 || r > 0 !== this.recarregava) { this.vez = 7; this.recarregava = r > 0; this.pode = podeUsar(m, v, i); }
    const pode = this.pode;
    this.vazia.por(false);
    this.pronta.por(pode === 0);
    this.semEnergia.por(v.energia < custo(f));
    this.falta.texto(r > 0 ? Math.ceil(r) : "");
    this.enche.por(r > 0 ? Math.round((r / recarga(f)) * 100) / 100 : v.tSemPoder > 0 ? 1 : 0);
    this.pisca.por((FUNCOES[f] === "turbo" && v.tTurbo > 0) || (FUNCOES[f] === "blindagem" && v.tBlindTat > 0));
  }
}

/** Seta na borda de baixo: quem está atrás, de que lado e a que distância. */
class Seta {
  readonly el = h("div", { class: "seta" }, ic("alerta"), h("b"), h("i", {}, "m"));
  private d = new Campo(this.el.querySelector("b")!);
  private x = new Prop(this.el, "left");
  private o = new Prop(this.el, "opacity");
  private perto = new Liga(this.el, "perto");
  mostrar(x: number, dist: number): void {
    this.x.por(`${Math.round(50 + limitar(x, -1.3, 1.3) * 30)}%`);
    this.d.texto(Math.max(0, Math.round(dist)));
    this.o.por(1);
    this.perto.por(dist < 14);
  }
  esconder(): void {
    this.o.por(0);
  }
}

interface Aviso { el: HTMLElement; ate: number; chave: string }

/** Parte comum dos dois painéis: cerco, avisos, setas de perigo, mapa e contagem. */
export abstract class Painel {
  readonly raiz: HTMLElement;
  protected cerco = h("div", { class: "cerco" });
  protected avisos = h("div", { class: "avisos", role: "status", "aria-live": "polite" });
  protected setas = h("div", { class: "setas" });
  private perigoX = new Float32Array(4);
  private perigoD = new Float32Array(4);
  /** distância mínima entre duas setas (a faixa inteira vai de -1 a 1) */
  protected vaoSetas = 0.3;
  protected vaoBase = 26.6;
  protected mapa = h("div", { class: "mapa" });
  protected grande = h("div", { class: "contagem", "aria-live": "assertive" });
  protected redeEl = h("div", { class: "rede" }, ic("conexao"), h("b"));
  private redeN = new Campo(this.redeEl.querySelector("b")!);
  private redeRuim = new Liga(this.redeEl, "ruim");
  private listaSetas: Seta[] = [];
  private cercoP: Prop; private cercoN: Campo; private cercoNivel: Prop;
  private marcas = new Map<number, { el: HTMLElement; p: Prop; tipo: string }>();
  private pAvanco: Prop;
  private falta: Campo;
  private emTela: Aviso[] = [];
  private contagemAntes = -1;
  private agora = 0;
  protected eu!: Veiculo;
  private ultimoCerco = 0;

  constructor(readonly classe: "pc" | "celular") {
    this.raiz = h("div", { class: `painel p-${classe}` });
    const barra = h("div", { class: "cerco-barra" }, h("span", { class: "cerco-cheio" }), h("span", { class: "cerco-marca m50" }), h("span", { class: "cerco-marca m80" }));
    const n = h("b");
    this.cerco.append(ic("alerta"), h("span", { class: "cerco-t" }, T.corrida.cerco), barra, n);
    this.cercoP = new Prop(this.cerco, "--p");
    this.cercoN = new Campo(n);
    this.cercoNivel = new Prop(this.cerco, "data-nivel");
    for (let i = 0; i < 4; i++) {
      const s = new Seta();
      s.esconder();
      this.listaSetas.push(s);
      this.setas.append(s.el);
    }
    const falta = h("b");
    this.falta = new Campo(falta);
    const via = h("div", { class: "via" }, h("span", { class: "via-feito" }), h("i", { class: "t1" }), h("i", { class: "t2" }), h("i", { class: "t3" }));
    this.mapa.append(h("div", { class: "mapa-alvo" }, ic("divisa"), falta, h("span", {}, T.geral.km)), via);
    this.pAvanco = new Prop(via, "--p");
    this.via = via;
    this.redeEl.hidden = true;
    this.grande.hidden = true;
  }
  private via: HTMLElement;

  /** montagem para uma corrida nova */
  comecar(p: Partida): void {
    this.eu = p.eu;
    for (const m of this.marcas.values()) m.el.remove();
    this.marcas.clear();
    for (const a of this.emTela) a.el.remove();
    this.emTela = [];
    this.contagemAntes = -1;
    this.ultimoCerco = 0;
    this.agora = 0;
    this.raiz.classList.toggle("policia", !p.eu.fug);
    this.raiz.classList.toggle("fugitivo", p.eu.fug);
    this.redeEl.hidden = !p.online;
    this.cerco.hidden = p.treino;
  }

  /** Mensagem curta no alto da tela. `chave` evita repetir a mesma. */
  avisar(texto: string, tipo: "perigo" | "bom" | "info" = "info", icon = "alerta", dur = 2.4, chave = texto): void {
    const ja = this.emTela.find((a) => a.chave === chave);
    if (ja) {
      ja.ate = this.agora + dur;
      const t = ja.el.querySelector("span:last-child")!;
      if (t.textContent !== texto) t.textContent = texto;
      return;
    }
    const el = h("div", { class: "aviso " + tipo }, ic(icon), h("span", {}, texto));
    this.avisos.append(el);
    this.emTela.push({ el, ate: this.agora + dur, chave });
    while (this.emTela.length > 2) this.emTela.shift()!.el.remove();
  }

  evento(e: Evento, p: Partida): void {
    const eu = p.eu, C = T.corrida, meu = e.v === eu.id;
    switch (e.t) {
      case "avisoFunc": if (meu && C.avisos[e.a]) this.avisar(C.avisos[e.a]!, "perigo", ICONE_FUNCAO[e.a], 2.6, "func" + e.a); break;
      case "acertou": if (meu) this.avisar(`${C.acertou}: ${T.funcoes.nomes[e.a] ?? ""}`, "bom", "certo"); break;
      case "escapou":
        if (eu.fug && (meu || e.a === 7)) this.avisar(`${C.escapei}: ${T.funcoes.nomes[e.a] ?? ""}`, "bom", "certo", 1.8);
        else if (!eu.fug && (e.b === eu.id || meu)) this.avisar(`${C.escapou}: ${T.funcoes.nomes[e.a] ?? ""}`, "info", ICONE_FUNCAO[e.a], 1.8);
        break;
      case "pedraCaindo": if (Math.abs(e.s - eu.s) < 260) this.avisar(C.perigos.pedraCaindo, "perigo", "p-pedras", 2, "pedra"); break;
      case "fio": if (meu) this.avisar(C.perigos.fio, "perigo", "p-fio"); break;
      case "destruido": if (meu && !eu.fug) this.avisar(C.perigos.destruido, "perigo", "alerta", 3.6); break;
      case "voltou": if (meu) this.avisar(C.perigos.voltou, "bom", "certo"); break;
      case "oficina": if (meu) this.avisar(C.perigos.oficina, "bom", "reparo"); break;
      case "quase": if (meu) this.avisar(`${C.perigos.quase} +${B.nitro.quaseBatida}`, "bom", "nitro", 1.1, "quase"); break;
      case "vacuo": if (meu) this.avisar(C.perigos.vacuo, "bom", "nitro", 1.2, "vacuo"); break;
      case "itemApagado": if (eu.fug || meu) this.avisar(C.perigos.itemApagado, eu.fug ? "info" : "bom", "drone"); break;
      case "escudo": if (meu) this.avisar(C.perigos.escudo, "bom", "escudo", 1.4); break;
      case "pregos": if (meu) this.avisar(C.perigos.pregos, "perigo", "pregos"); break;
      case "item": if (meu) this.avisar(T.itens.nomes[e.a]!, "bom", ICONE_ITEM[e.a], 1.3, "item"); break;
      case "negado":
        if (!meu) break;
        if (e.a === 1) this.avisar(C.semItem, "info", "alerta", 0.9, "negado");
        else this.avisar(C.negado[e.a - 10] ?? "", "info", "alerta", 1.1, "negado");
        break;
      default: break;
    }
  }

  atualizar(p: Partida, dt: number, ping: number): void {
    this.agora += dt;
    const m = p.mundo, eu = (this.eu = p.eu);
    // cerco
    const c = Math.round(m.cerco);
    this.cercoP.por(c / 100);
    this.cercoN.texto(c + "%");
    const n = c >= B.cerco.alerta2 ? 2 : c >= B.cerco.alerta1 ? 1 : 0;
    this.cercoNivel.por(n);
    if (n > this.ultimoCerco) this.avisar((eu.fug ? T.corrida.cercoAlerta : T.corrida.cercoPolicia)[n]!, eu.fug ? "perigo" : "bom", "alerta", 2.2, "cerco");
    this.ultimoCerco = n;
    // contagem
    const k = p.contagem > 0 ? Math.ceil(p.contagem - 0.4) : p.contagem === 0 && this.contagemAntes > 0 ? 0 : -1;
    if (p.contagem > 0) {
      if (k !== this.contagemAntes) {
        this.contagemAntes = Math.max(1, k);
        this.grande.hidden = false;
        this.grande.textContent = k > 3 || k < 1 ? T.corrida.prepare : String(k);
        this.grande.classList.toggle("texto", k > 3 || k < 1);
      }
    } else if (this.contagemAntes > 0) {
      this.contagemAntes = 0;
      this.grande.textContent = T.corrida.largada;
      this.grande.classList.add("texto");
      setTimeout(() => { if (this.contagemAntes === 0) this.grande.hidden = true; }, 900);
    } else if (this.contagemAntes < 0) this.grande.hidden = true;
    // setas de perigo
    let i = 0;
    const ps = this.perigoX, pd = this.perigoD;
    for (const v of m.veiculos) {
      if (v === eu || !v.vivo || i >= 4 || v.lado === eu.lado) continue;
      const d = eu.s - v.s;
      if (d < 1.5 || d > 130) continue;
      // guarda em ordem, da esquerda para a direita
      let k = i++;
      const x = limitar((v.x - eu.x) / 7, -1, 1);
      while (k > 0 && ps[k - 1]! > x) { ps[k] = ps[k - 1]!; pd[k] = pd[k - 1]!; k--; }
      ps[k] = x;
      pd[k] = d - 4.6;
    }
    // viaturas lado a lado: as setas se afastam para dar para ler as duas distâncias
    for (let volta = 0; volta < 3; volta++)
      for (let k = 1; k < i; k++) {
        const falta = this.vaoSetas - (ps[k]! - ps[k - 1]!);
        if (falta > 0) { ps[k - 1]! -= falta / 2; ps[k]! += falta / 2; }
      }
    for (let k = 0; k < 4; k++) if (k < i) this.listaSetas[k]!.mostrar(ps[k]!, pd[k]!); else this.listaSetas[k]!.esconder();
    // mapa do percurso
    const L = m.pista.comprimento, f = m.fugitivo;
    const frente = f ?? eu;
    this.pAvanco.por(Math.round(limitar(frente.s / L, 0, 1) * 1000) / 1000);
    this.falta.texto(numero(Math.max(0, L - frente.s) / 1000, 1));
    const visto = eu.fug || m.marcado() || !f || (Math.abs(f.s - eu.s) < 160 && f.tBloqueador <= 0) || Math.floor(this.agora / B.viatura.radarACada) % 2 === 0;
    for (const v of m.veiculos) {
      let q = this.marcas.get(v.id);
      const tipo = v.fug ? "fug" : v === eu ? "eu pol" : "pol";
      if (!q) {
        const el = h("span", { class: "marca-mapa " + tipo });
        this.via.append(el);
        q = { el, p: new Prop(el, "--p"), tipo };
        this.marcas.set(v.id, q);
      }
      const some = !v.ativo || (v.fug && !eu.fug && f!.tBloqueador > 0);
      if (q.el.hidden !== some) q.el.hidden = some;
      if (!v.fug || visto) q.p.por(Math.round(limitar(v.s / L, 0, 1) * 1000) / 1000);
    }
    if (p.online) {
      this.redeN.texto(`${Math.round(ping)} ms`);
      this.redeRuim.por(ping > 180);
      if (ping > 180) this.avisar(T.rede.lenta, "info", "conexao", 2, "lenta");
    }
    if (eu.vivo && eu.v < 6 && p.contagem <= 0 && !p.fim) this.avisar(T.corrida.parado, "info", "velocidade", 0.6, "parado");
    // avisos vencidos
    for (let a = this.emTela.length - 1; a >= 0; a--) if (this.emTela[a]!.ate < this.agora) this.emTela.splice(a, 1)[0]!.el.remove();
    this.desenhar(p);
  }
  protected abstract desenhar(p: Partida): void;
  /** chamado quando a tela muda de tamanho ou as preferências mudam */
  arrumar(): void {
    // letra maior ou tela mais estreita: as setas precisam de mais espaço entre si; no modo daltônico elas têm um ícone
    const letra = parseFloat(document.documentElement.style.fontSize) || 16;
    this.vaoSetas = Math.min(0.95, this.vaoBase * (prefs.daltonico ? 1.42 : 1) * letra / Math.max(320, innerWidth));
  }
  protected daltonico(): boolean {
    return prefs.daltonico;
  }
}
