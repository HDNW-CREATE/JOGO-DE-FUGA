import { B } from "./balance.ts";
import type { Mundo } from "./mundo.ts";
import type { Veiculo } from "./veiculo.ts";
import { limitar, type Comando } from "./tipos.ts";

const lim = { min: 0, max: 0 };
const T = ["inv", "tLama", "tAqua", "tOleo", "tPregos", "tFio", "tRodopio", "tProtecao", "tSemNitro", "tSemPoder", "tBuraco", "tBlind", "tFumaca", "tIma",
  "tTodoTerreno", "tBloqueador", "tIsca", "tReflexo", "tTurbo", "tBlindTat", "rec0", "rec1", "rec2", "rec3"] as const;

/** Um passo do carro. Usado igual no servidor, no solo e na previsão do cliente. */
export function passoVeiculo(m: Mundo, v: Veiculo, c: Comando, dt: number): void {
  v.as = v.s;
  v.ax = v.x;
  v.ay = v.y;
  for (const k of T) if (v[k] > 0) v[k] = Math.max(0, v[k] - dt);
  if (!v.vivo) {
    v.v *= Math.exp(-1.6 * dt);
    v.vx = 0;
    v.s += v.v * dt;
    return;
  }
  const D = v.dados;
  const C = B.carro;
  const p = m.pista;
  const noAr = v.y > 0.02;
  const atalho = p.noAtalho(v.s, v.x);
  const naTerra = (Math.abs(v.x) > 7.2 && !p.zonaEm(v.s, "oficina")) || atalho;
  const tt = v.tTodoTerreno > 0;

  // aderência
  let ader = 1 - (1 - C.chuvaAderencia) * p.molhado(v.s);
  let vMax: number = D.vMax;
  v.superficie = noAr ? 6 : 0;
  if (naTerra && !noAr) {
    v.superficie = 1;
    if (!tt) {
      ader *= C.acostamentoAderencia;
      vMax *= atalho ? 0.9 : C.acostamentoVMax;
    }
  }
  let controle = 1;
  const sup = m.superficieEm(v);
  if (!noAr && sup) {
    if (sup === "areia") {
      v.superficie = 4;
      if (!tt) ader *= B.obstaculos.areia.aderencia;
    } else if (sup === "galhos") {
      v.superficie = 5;
      ader *= B.obstaculos.galhos.aderencia;
    } else if (sup === "lama") v.superficie = 2;
    else if (sup === "poca") v.superficie = 3;
    else if (sup === "oleo") v.superficie = 7;
  }
  if (v.tLama > 0) controle *= B.obstaculos.lama.controle;
  if (v.tAqua > 0) controle *= B.obstaculos.poca.controle;
  if (v.tPregos > 0) {
    controle *= B.funcoes.pregos.controle;
    vMax *= B.funcoes.pregos.vMax;
  }
  if (v.tOleo > 0) controle = 0.12;
  if (v.tRodopio > 0) controle = 0;
  if (noAr) controle *= C.controleNoAr;

  // nitro e turbo
  let base: number = D.aceleracao;
  const podeNitro = v.fug && v.tSemNitro <= 0 && v.tFio <= 0 && v.tRodopio <= 0;
  if (v.fug) {
    if (c.nitro && podeNitro && (v.nitroLigado ? v.nitro > 0 : v.nitro >= B.nitro.minimoParaLigar)) {
      if (!v.nitroLigado) m.evento("nitro", v.id, 1, 0, v.s, v.x);
      v.nitroLigado = 1;
      v.nitro = Math.max(0, v.nitro - (B.nitro.maximo / B.nitro.duracao) * dt);
      vMax += D.vMaxNitro - D.vMax;
      base *= B.nitro.empuxo;
    } else {
      v.nitroLigado = 0;
      if (v.v > 50 && !noAr) v.nitro = Math.min(B.nitro.maximo, v.nitro + B.nitro.recargaBase * dt);
    }
  } else {
    v.nitroLigado = v.tTurbo > 0 ? 1 : 0;
    if (v.tTurbo > 0) {
      vMax += D.vMaxNitro - D.vMax;
      base *= B.nitro.empuxo;
    }
    vMax *= 1 + m.ajudaDistancia(v);
  }
  if (v.tGancho > 0 && !v.fug) vMax += 2;

  // motor e freio
  v.acelerando = c.acel;
  v.freando = c.freio;
  if (v.tRodopio > 0) {
    v.v -= 11 * dt;
  } else if (!noAr) {
    const r = v.v / vMax;
    if (c.acel > 0 || r > 1) v.v += base * (1 - r * r) * ader * (r > 1 ? 1 : c.acel) * dt;
    else v.v -= C.arrasto * dt;
    if (c.freio > 0) v.v -= D.freio * c.freio * ader * dt;
    if (c.mao) v.v -= C.freioDeMao * ader * dt;
  }
  const puxado = m.puxaoGancho(v);
  if (puxado > 0) v.v -= puxado * dt;
  if (v.v < 0) v.v = 0;

  // direção
  v.volante = c.volante;
  const forca = limitar(v.v / C.velocidadeVolantePleno, 0, 1);
  let alvo = c.volante * D.lateral * ader * controle * forca * (c.mao ? C.freioDeMaoLateral : 1);
  if (v.tOleo > 0) alvo += v.dirOleo * B.obstaculos.oleo.deslize * forca;
  if (v.tRodopio <= 0) v.vx += (alvo - v.vx) * (1 - Math.exp(-C.respostaLateral * (noAr ? 0.25 : 1) * dt));
  else v.vx *= Math.exp(-2.2 * dt);

  // a curva empurra para fora; o vento empurra para o lado
  const k = p.curvaEm(v.s);
  const deriva = noAr ? 0 : -C.derivaCurva * v.v * v.v * k;
  const vento = noAr ? 0 : p.ventoEm(v.s, m.tempo);
  v.x += (v.vx + deriva + vento) * dt;
  v.s += v.v * dt * (atalho ? 1.16 : 1); // o atalho corta caminho

  // cercas
  p.limites(v.s, v.x, lim);
  if (v.x < lim.min || v.x > lim.max) {
    const lado = v.x < lim.min ? -1 : 1;
    v.x = lado < 0 ? lim.min : lim.max;
    if (v.vx * lado > 0) v.vx = -v.vx * 0.25;
    if (v.v > 18) {
      v.v -= C.raspar * dt;
      m.evento("raspar", v.id, lado, 0, v.s, v.x + lado);
    }
  }

  // altura
  if (v.y > 0 || v.vy > 0) {
    v.vy -= C.gravidade * dt;
    v.y += v.vy * dt;
    if (v.y <= 0) {
      m.evento("pouso", v.id, Math.round(-v.vy * 10), 0, v.s, v.x);
      v.y = 0;
      v.vy = 0;
    }
  }
  // sujeira sai na chuva
  if (v.sujeira > 0) v.sujeira = Math.max(0, v.sujeira - dt * (p.molhado(v.s) > 0.5 ? 0.045 : 0.006));
}
