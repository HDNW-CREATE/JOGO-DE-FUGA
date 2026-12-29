import { B } from "./balance.ts";
import type { Mundo } from "./mundo.ts";
import { podeUsar } from "./policia.ts";
import { Sorteio } from "./sorteio.ts";
import { DADOS_TRANSITO, FUNCOES, ITENS, TRANSITO, comandoVazio, limitar, type Comando, type Nivel, type TipoObst } from "./tipos.ts";
import type { Veiculo } from "./veiculo.ts";

/** Quanto cada obstáculo assusta o robô. */
const MEDO: Partial<Record<TipoObst, number>> = {
  barreira: 100, setaObra: 100, bloqueio: 95, tronco: 80, pedra: 70, pregos: 70, cavalete: 42, caixa: 36, fio: 34, buraco: 30, oleo: 24, lama: 32, poca: 14, areia: 12, cone: 8,
};

export class Cerebro {
  readonly sorte: Sorteio;
  readonly cmd: Comando = comandoVazio();
  tDecide = 0;
  alvoX = 0;
  pendX = 0;
  tPend = 0;
  erro = 0;
  tErro = 0;
  medo = 0;
  freia = 0;
  tPoder = 1;
  soltaBotao = 0;
  papel = 0; // 0 pressiona, 1 flanqueia, 2 prepara bloqueio
  tPapel = 0;
  zig = 0;
  tAtaque = 0; // > 0 atacando, < 0 recuando para tomar fôlego
  constructor(public nivel: Nivel, semente: number) {
    this.sorte = new Sorteio(semente);
    this.tPoder = this.sorte.entre(1, 3);
    this.tAtaque = -B.robos[nivel].folga * this.sorte.entre(0.8, 1.2); // deixa o fugitivo largar
  }
}

const CAND = 21;

/** Decide o comando do robô. Ele usa os mesmos controles e regras de uma pessoa. */
export function pensar(m: Mundo, v: Veiculo, c: Cerebro, dt: number): Comando {
  const N = B.robos[c.nivel];
  const cmd = c.cmd;
  cmd.usar = -1;
  if (!v.vivo) return cmd;
  const fug = m.fugitivo;

  // vê o mundo de tempos em tempos e age depois do tempo de reação
  c.tDecide -= dt;
  if (c.tDecide <= 0) {
    c.tDecide = N.reacao * 0.55;
    if (c.tPend <= 0) c.tPend = N.reacao;
    c.pendX = escolherLateral(m, v, c, fug);
  }
  if (c.tPend > 0) {
    c.tPend -= dt;
    if (c.tPend <= 0) c.alvoX = c.pendX;
  }
  c.tErro -= dt;
  if (c.tErro <= 0) {
    c.tErro = c.sorte.entre(0.5, 1.4);
    c.erro = c.sorte.entre(-N.erro, N.erro);
  }

  // volante: mira no alvo e compensa a curva e o vento
  const k = m.pista.curvaEm(v.s + v.v * 0.15);
  const deriva = B.carro.derivaCurva * v.v * v.v * k - m.pista.ventoEm(v.s, m.tempo);
  let alvo = c.alvoX + c.erro;
  if (!v.fug && m.naFumaca(v)) alvo += c.sorte.entre(-3, 3);
  if (v.fug && puxado(m)) {
    c.zig += dt;
    alvo += Math.sin(c.zig * 9) * 4;
  }
  const des = (alvo - v.x) * 2.6 + deriva;
  cmd.volante = limitar(des / v.dados.lateral, -1, 1);
  if (v.superficie === 7 && v.fug) cmd.volante *= 0.4;

  // velocidade
  cmd.acel = 1;
  cmd.freio = 0;
  cmd.nitro = false;
  if (v.v > v.dados.vMax * N.ritmo && N.ritmo < 1) cmd.acel = 0;
  if (c.freia > 0) {
    c.freia -= dt;
    cmd.acel = 0;
    cmd.freio = 0.7;
  }
  if (v.fug) velocidadeFugitivo(m, v, c, cmd, N.nitro);
  else if (fug) velocidadePolicia(m, v, c, cmd, fug, dt);

  // poderes e itens
  c.tPoder -= dt;
  if (c.soltaBotao > 0) c.soltaBotao -= dt;
  else if (c.tPoder <= 0) {
    c.tPoder = c.sorte.entre(0.25, 0.6) / N.poder;
    const u = v.fug ? escolherItem(m, v) : escolherFuncao(m, v, c);
    if (u >= 0 && c.sorte.chance(N.poder)) {
      cmd.usar = u;
      c.soltaBotao = 0.12;
    }
  }
  cmd.sirene = true;
  cmd.holofote = !!fug && m.pista.trecho(v.s) >= 1;
  return cmd;
}

const puxado = (m: Mundo): boolean => m.veiculos.some((p) => !p.fug && p.tGancho > 0);

function escolherLateral(m: Mundo, v: Veiculo, c: Cerebro, fug: Veiculo | undefined): number {
  const N = B.robos[c.nivel];
  const alcance = Math.min(m.pista.visaoEm(v.s), Math.max(45, v.v * N.visao));
  const custoX = custos;
  custoX.fill(0);
  const meia = v.dados.largura / 2;
  const L = B.pista.limite - 0.3;
  const xDe = (i: number) => -L + (2 * L * i) / (CAND - 1);
  const LAT = v.dados.lateral * 0.8;
  /** tIni e tFim: segundos em que o objeto estará ao lado do carro. Simula o caminho até cada alvo. */
  const ameaca = (dist: number, x: number, larg: number, peso: number, tIni: number, tFim: number) => {
    const urg = peso * (1.25 - 0.75 * limitar(dist / alcance, 0, 1));
    const meio = larg / 2 + meia + 0.1;
    const a0 = LAT * Math.max(0, tIni - 0.12), a1 = LAT * Math.max(0, tFim - 0.12);
    for (let i = 0; i < CAND; i++) {
      const cx = xDe(i);
      const dif = cx - v.x, sg = dif < 0 ? -1 : 1, tot = Math.abs(dif);
      const p0 = v.x + sg * Math.min(a0, tot), p1 = v.x + sg * Math.min(a1, tot);
      const folga = Math.max(Math.min(p0, p1) - x, x - Math.max(p0, p1)) - meio;
      if (folga < 0) custoX[i]! += urg;
      else if (folga < 0.35) custoX[i]! += urg * 0.35;
    }
  };
  m.cadaObstaculo(v.s + 1, v.s + alcance, (o) => {
    const peso = MEDO[o.tipo];
    if (!peso || Math.abs(o.x) > 9) return;
    if (!v.fug && (o.tipo === "bloqueio" || o.tipo === "pregos")) return;
    if (v.fug && o.tipo === "pregos" && v.reforcado) return;
    if ((o.tipo === "lama" || o.tipo === "poca" || o.tipo === "areia") && v.tTodoTerreno > 0) return;
    if (v.tBlind > 0 && o.tipo === "cavalete") return;
    const d = o.s - v.s, vel = Math.max(12, v.v);
    ameaca(d, o.x, o.larg, peso, Math.max(0, d - o.comp / 2 - 2.4) / vel, (d + o.comp / 2 + 2.4) / vel);
  });
  for (const t of m.carros) {
    const T = DADOS_TRANSITO[TRANSITO[t.tipo]!];
    const d = t.s - v.s;
    if (d < -T.c / 2 - 3 || d > alcance * 1.1) continue;
    const vao = Math.max(0, d - T.c / 2 - 2.4);
    const rel = v.v - t.v;
    const tIni = rel > 1 ? vao / rel : vao > 6 ? 9 : 0;
    const tFim = rel > 1 ? (d + T.c / 2 + 3) / rel : 9;
    if (tIni > N.visao * 1.15 && vao > 30) continue;
    // com seta ligada, conta a faixa de agora e a de destino
    const dest = [-5.25, -1.75, 1.75, 5.25][t.faixa]!;
    const peso = 62 * N.ousadia + 20;
    const x = t.batido > 0 || !t.seta ? t.x : (t.x + dest) / 2;
    ameaca(Math.min(vao, alcance), x, T.l + (t.seta ? Math.abs(dest - t.x) : 0), peso, tIni, tFim);
  }
  // preferências
  const zona = m.pista.zonaEm(v.s + 60, "atalho");
  for (let i = 0; i < CAND; i++) {
    const x = xDe(i);
    custoX[i]! += Math.abs(x - v.x) * 0.55;
    if (Math.abs(x) > 6.6 && !zona) custoX[i]! += 9;
    if (v.fug) {
      for (const p of m.veiculos) {
        if (p.fug || !p.vivo) continue;
        const d = v.s - p.s;
        if (d > -9 && d < 16) custoX[i]! += Math.max(0, 5 - Math.abs(x - p.x)) * 3.2;
        else if (d > -45 && d < 0) custoX[i]! += Math.max(0, 3 - Math.abs(x - p.x)) * 6;
        if (p.tToque > 0 || p.tPulso > 0) custoX[i]! += Math.max(0, 4.5 - Math.abs(x - p.x)) * 5 + Math.max(0, 3 - Math.abs(x - p.xPulso)) * (p.tPulso > 0 ? 6 : 0);
      }
      if (v.item2 === 0)
        for (const it of m.pista.itens) {
          if (it.s < v.s + 5) continue;
          if (it.s > v.s + 130) break;
          if (!m.itensPegos.has(it.id)) custoX[i]! += Math.min(6, Math.abs(x - it.x)) * 0.9;
        }
      if (m.corredor.t > 0) {
        const cx = -3.5 + m.corredor.livre * 3.5;
        custoX[i]! += Math.max(0, Math.abs(x - cx) - 2.4) * 2.5;
      }
    } else if (fug) {
      custoX[i]! += Math.abs(x - posicaoDesejada(m, v, c, fug)) * (Math.abs(fug.s - v.s) < 60 ? 2.4 : 0.9);
      for (const p of m.veiculos) if (p !== v && !p.fug && p.vivo && Math.abs(p.s - v.s) < 11) custoX[i]! += Math.max(0, 2.6 - Math.abs(x - p.x)) * 9;
    }
  }
  let melhor = 0;
  for (let i = 1; i < CAND; i++) if (custoX[i]! < custoX[melhor]!) melhor = i;
  // tudo ruim: freia para dar tempo
  c.medo = custoX[melhor]!;
  if (c.medo > 55 && v.v > 26) c.freia = Math.max(c.freia, 0.28);
  return xDe(melhor);
}
const custos = new Float64Array(CAND);

function posicaoDesejada(m: Mundo, v: Veiculo, c: Cerebro, f: Veiculo): number {
  // cada viatura tem um papel; nunca todas empilhadas
  const outras = m.veiculos.filter((p) => !p.fug && p.vivo);
  const ordem = outras.indexOf(v);
  if (outras.length > 1) c.papel = (ordem + Math.floor(m.tempo / 9)) % Math.min(3, outras.length);
  else c.papel = Math.floor(m.tempo / 7) % 2;
  const isca = f.tIsca > 0 && f.s - v.s > 14;
  const alvo = isca ? -f.x : f.x;
  if (f.tBloqueador > 0 && f.s - v.s > 60) return v.x;
  const lado = v.x > f.x ? 1 : -1;
  if (c.papel === 0) return alvo;
  if (c.papel === 1) return limitar(alvo + lado * 2.5, -7, 7);
  return limitar(alvo - Math.sign(alvo || 1) * 3.2, -7, 7);
}

function velocidadeFugitivo(m: Mundo, v: Veiculo, c: Cerebro, cmd: Comando, vontade: number): void {
  let perto = 999;
  for (const p of m.veiculos) if (!p.fug && p.vivo) perto = Math.min(perto, v.s - p.s > -8 ? Math.abs(v.s - p.s) : 999);
  const perigo = perto < 11 || m.cerco > 18;
  if (c.medo < 45 && v.nitro > (v.nitroLigado ? 0 : 20) && (perigo || v.nitro > 97)) cmd.nitro = c.sorte.n() < vontade || v.nitroLigado > 0;
  if (cmd.nitro) {
    cmd.freio = 0;
    cmd.acel = 1;
  }
  // oficina: só entra quando precisa e tem folga
  const z = m.pista.zonaEm(v.s + 45, "oficina") ?? m.pista.zonaEm(v.s, "oficina");
  if (z && v.resist < 45 && perto > 120 && !m.oficinasUsadas.has(`${z.s0}`)) {
    c.alvoX = z.dado * 9;
    if (v.v > B.itens.oficinaVMax - 1) {
      cmd.acel = 0;
      cmd.freio = 1;
    }
    cmd.nitro = false;
  }
}

function velocidadePolicia(m: Mundo, v: Veiculo, c: Cerebro, cmd: Comando, f: Veiculo, dt: number): void {
  const ds = f.s - v.s;
  // ataca por alguns segundos e recua: dá respiro e deixa a perseguição viva
  const N = B.robos[c.nivel];
  if (Math.abs(ds) < 24) {
    if (c.tAtaque > 0) {
      c.tAtaque -= dt;
      if (c.tAtaque <= 0) c.tAtaque = -c.sorte.entre(N.recuo[0]!, N.recuo[1]!);
    } else {
      c.tAtaque += dt;
      if (c.tAtaque >= 0) c.tAtaque = c.sorte.entre(N.ataque[0]!, N.ataque[1]!);
    }
  }
  const alvo = c.papel === 2 ? 34 : c.tAtaque < 0 ? 15 : c.papel === 1 ? 1.5 : 5.4;
  const e = ds - alvo;
  if (e > 14 || c.freia > 0) return;
  // controla a distância para ficar colado
  const quer = f.v + limitar(e * 0.9, -14, 12);
  if (v.v > quer + 0.6) {
    cmd.acel = 0;
    cmd.freio = limitar((v.v - quer) / 9, 0, 1);
  } else cmd.acel = limitar((quer - v.v) / 2.2 + 0.35, 0, 1);
  if (m.naFumaca(v)) {
    cmd.acel = Math.min(cmd.acel, 0.25);
    cmd.freio = Math.max(cmd.freio, 0.12);
  }
}

function escolherItem(m: Mundo, v: Veiculo): number {
  let perto = 999, colado = 0;
  for (const p of m.veiculos) {
    if (p.fug || !p.vivo) continue;
    const d = v.s - p.s;
    if (d > -6 && d < perto) perto = d;
    if (Math.abs(d) < 9 && Math.abs(p.x - v.x) < 4.2) colado++;
  }
  const itens = v.itens();
  for (let i = 0; i < 3; i++) {
    const t = ITENS[itens[i]!]!;
    let usa = false;
    if (t === "reparo") usa = v.resist < 62;
    else if (t === "blindagem") usa = v.tBlind <= 0 && (colado > 0 || m.cerco > 30 || v.resist < 40);
    else if (t === "fumaca") usa = perto < 26 && (colado > 0 || m.cerco > 15);
    else if (t === "oleo") usa = perto > 5 && perto < 34;
    else if (t === "pulso") usa = perto < 24 && (colado > 0 || m.veiculos.some((p) => p.tTurbo > 0 || p.tToque > 0 || p.tPulso > 0 || p.tGancho > 0));
    else if (t === "ima") usa = m.pista.itens.some((o) => o.s > v.s && o.s < v.s + 160);
    else if (t === "todoTerreno") usa = v.superficie === 2 || v.superficie === 4 || m.pista.trecho(v.s) === 2;
    else if (t === "bloqueador") usa = m.heli > 0 || perto < 90;
    else if (t === "isca") usa = perto < 80;
    else if (t === "reforcado") usa = v.reforcado === 0;
    else if (t === "reflexo") usa = perto < 40;
    if (usa) return i;
  }
  // mochila cheia: gasta algo para liberar espaço
  return itens[2] !== 0 && perto < 70 && ITENS[itens[0]!] !== "reparo" ? 0 : -1;
}

function escolherFuncao(m: Mundo, v: Veiculo, c: Cerebro): number {
  const f = m.fugitivo;
  if (!f?.vivo) return -1;
  const ds = f.s - v.s;
  const funcs = v.funcoes();
  const cego = f.tBloqueador > 0 && ds > 60;
  for (let k = 0; k < 4; k++) {
    const i = (k + v.id) % 4;
    const nome = FUNCOES[funcs[i]!]!;
    let quer = false;
    switch (nome) {
      case "turbo": quer = ds > 16 && ds < 260 && c.medo < 30; break;
      case "toque": quer = ds > 0 && ds < 6 && Math.abs(f.x - v.x) < 2.8; break;
      case "pregos": quer = ds < 420 && f.tPregos <= 0 && !cego; break;
      case "bloqueio": quer = ds < 500 && !cego; break;
      case "helicoptero": quer = ds > 40 && !m.pista.zonaEm(f.s, "tunel"); break;
      case "drone": quer = f.resist < 70 || c.papel === 2; break;
      case "pulso": quer = ds < 55 && ds > -10 && f.nitro > 25; break;
      case "gancho": quer = ds < 9 && Math.abs(f.x - v.x) < 4; break;
      case "reforco": quer = ds < 400; break;
      case "barreiraMovel": quer = ds < 300 && !cego; break;
      case "semaforo": quer = ds < 160; break;
      case "blindagem": quer = m.dinamicos.some((d) => d.tipo === "oleo" && d.s > v.s && d.s < v.s + 60) || (m.pista.trecho(v.s) >= 2 && c.sorte.chance(0.1)); break;
    }
    if (quer && podeUsar(m, v, i) === 0) return i;
  }
  return -1;
}
