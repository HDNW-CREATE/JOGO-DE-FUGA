import { ITENS, limitar } from "@fuga/regras";
import { ICONE_ITEM, caminho } from "../interface/icones.ts";
import textos from "../textos/pt-BR.json";
import type { Figura } from "./lote.ts";

/** Atlas desenhado na hora: placas, itens, fichas, muretas, túnel, prédios e feixes de luz. */
export const LARG = 2048, ALT = 1536;
const VERDE = "#0d5a38", VERDE_ESC = "#073a24", AMARELO = "#f7c51d", BRANCO = "#f4f4ec", PRETO = "#14181a", LARANJA = "#f28a1c";
const T_PLACAS = 5;

/** ruído suave em duas dimensões, de 0 a 1 */
function nuvem(x: number, y: number, semente: number): number {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
  const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  const n = (p: number, q: number) => {
    let k = Math.imul(p ^ Math.imul(q, 374761393) ^ (semente * 1274126177), 668265263);
    k = Math.imul(k ^ (k >>> 13), 1274126177);
    return ((k ^ (k >>> 16)) >>> 0) / 4294967296;
  };
  return (n(i, j) * (1 - u) + n(i + 1, j) * u) * (1 - v) + (n(i, j + 1) * (1 - u) + n(i + 1, j + 1) * u) * v;
}

export interface Placas {
  tela: HTMLCanvasElement;
  fig: Record<string, Figura>;
}

export function desenharPlacas(nomeDivisa = "DIVISA"): Placas {
  const tela = document.createElement("canvas");
  tela.width = LARG;
  tela.height = ALT;
  const c = tela.getContext("2d")!;
  const fig: Record<string, Figura> = {};
  let px = 4, py = 4, linha = 0;
  /** reserva um espaço e registra a figura; `m` = pixels por metro */
  const vaga = (nome: string, w: number, h: number, m: number, ax = w / 2, ay = 0): [number, number] => {
    if (px + w + 6 > LARG) {
      px = 4;
      py += linha + 8;
      linha = 0;
    }
    const x = px, y = py;
    px += w + 8;
    linha = Math.max(linha, h);
    if (y + h > ALT) console.warn("atlas de placas cheio:", nome);
    fig[nome] = { t: T_PLACAS, u0: x / LARG, v0: y / ALT, u1: (x + w) / LARG, v1: (y + h) / ALT, l: w / m, h: h / m, ax: ax / m, ay: ay / m, pontos: {} };
    return [x, y];
  };
  const forma = (pts: number[][], cor: string | CanvasGradient, tr = "", lt = 0): void => {
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x!, y!) : c.moveTo(x!, y!)));
    c.closePath();
    c.fillStyle = cor;
    c.fill();
    if (lt) {
      c.lineWidth = lt;
      c.strokeStyle = tr;
      c.stroke();
    }
  };
  const chanfro = (x: number, y: number, w: number, h: number, k: number): number[][] => [[x + k, y], [x + w - k, y], [x + w, y + k], [x + w, y + h - k], [x + w - k, y + h], [x + k, y + h], [x, y + h - k], [x, y + k]];
  const desenho = (nome: string, x: number, y: number, tam: number, cor: string): void => {
    c.save();
    c.translate(x - tam / 2, y - tam / 2);
    c.scale(tam / 24, tam / 24);
    c.fillStyle = cor;
    c.fill(caminho(nome), "evenodd");
    c.restore();
  };
  const texto = (t: string, x: number, y: number, tam: number, cor: string, alinha: CanvasTextAlign = "center", max?: number): void => {
    c.font = `700 ${tam}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    c.textAlign = alinha;
    c.textBaseline = "middle";
    c.fillStyle = cor;
    c.fillText(t, x, y, max);
  };
  const poste = (x: number, y: number, h: number, w = 7): void => {
    const g = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    g.addColorStop(0, "#5b6163");
    g.addColorStop(0.4, "#b9bfc0");
    g.addColorStop(1, "#4a4f51");
    c.fillStyle = g;
    c.fillRect(x - w / 2, y, w, h);
  };
  /** losango amarelo de advertência */
  const losango = (cx: number, cy: number, r: number, cor: string): void => {
    const p = (k: number) => [[cx, cy - k], [cx + k, cy], [cx, cy + k], [cx - k, cy]];
    forma(p(r), "#2a2d2e");
    forma(p(r - 2.5), cor);
    forma(p(r - 9), PRETO);
    forma(p(r - 12), cor);
  };

  // itens: placa de estrada em losango, com o desenho do item
  for (let i = 1; i < ITENS.length; i++) {
    const [x, y] = vaga(`item${i}`, 116, 116, 96, 58, -38);
    const cx = x + 58, cy = y + 58, r = 56;
    const nitro = i === 1;
    const fundo = nitro ? BRANCO : AMARELO;
    const p = (k: number) => [[cx - k * 0.42, cy - k], [cx + k * 0.42, cy - k], [cx + k, cy - k * 0.42], [cx + k, cy + k * 0.42], [cx + k * 0.42, cy + k], [cx - k * 0.42, cy + k], [cx - k, cy + k * 0.42], [cx - k, cy - k * 0.42]];
    forma(p(r), "#101413");
    forma(p(r - 3), fundo);
    forma(p(r - 8), nitro ? "#0b4d8f" : PRETO);
    forma(p(r - 11), nitro ? "#0f62b4" : "#1b2022");
    desenho(ICONE_ITEM[i]!, cx, cy, 62, nitro ? "#ffffff" : AMARELO);
  }
  // ficha: plaquinha verde de seis lados
  {
    const [x, y] = vaga("ficha", 76, 68, 92, 38, -46);
    const cx = x + 38, cy = y + 34;
    const p = (k: number) => [0, 1, 2, 3, 4, 5].map((a) => [cx + Math.cos((a * Math.PI) / 3) * k, cy + Math.sin((a * Math.PI) / 3) * k]);
    forma(p(37), "#062a1a");
    forma(p(35), BRANCO);
    forma(p(30), "#12a05f");
    desenho("p-pedras", cx - 1, cy, 0.01, BRANCO);
    forma([[cx - 20, cy + 14], [cx - 6, cy - 12], [cx + 1, cy], [cx + 7, cy - 6], [cx + 20, cy + 14]], BRANCO);
  }
  // placas de advertência
  const AVISOS = ["", "p-pedras", "p-quebraMolas", "p-fio", "p-atalho", "p-oficina", "p-neblina", "p-vento", "p-tunel"];
  const NOMES = textos.placas.avisos as string[];
  for (let i = 1; i < AVISOS.length; i++) {
    const [x, y] = vaga(`aviso${i}`, 122, 224, 70, 61, 0);
    poste(x + 61, y + 100, 124);
    if (i === 4 || i === 5) {
      forma(chanfro(x + 3, y + 3, 116, 106, 10), "#22282a");
      forma(chanfro(x + 5, y + 5, 112, 102, 9), BRANCO);
      forma(chanfro(x + 8, y + 8, 106, 96, 8), i === 4 ? VERDE : "#0f4f94");
      desenho(AVISOS[i]!, x + 61, y + 58, 74, BRANCO);
    } else {
      losango(x + 61, y + 61, 60, AMARELO);
      desenho(AVISOS[i]!, x + 61, y + 61, 58, PRETO);
    }
    forma(chanfro(x + 6, y + 126, 110, 32, 6), "#22282a");
    forma(chanfro(x + 8, y + 128, 106, 28, 5), BRANCO);
    texto(NOMES[i] ?? "", x + 61, y + 143, 22, PRETO, "center", 98);
  }
  // placas de obra: distância e estreitamento
  for (const [k, nome, metros] of [[0, "obra0", ""], [1, "obra1", "250 m"], [2, "obra2", "100 m"]] as const) {
    const [x, y] = vaga(nome, 122, 200, 70, 61, 0);
    poste(x + 61, y + 100, 100);
    losango(x + 61, y + 61, 60, LARANJA);
    desenho(k === 0 ? "p-obra" : "p-obra", x + 61, y + 61, 62, PRETO);
    if (metros) {
      forma(chanfro(x + 14, y + 124, 94, 32, 6), "#22282a");
      forma(chanfro(x + 16, y + 126, 90, 28, 5), LARANJA);
      texto(metros, x + 61, y + 141, 24, PRETO);
    }
  }
  // marcador de curva (chevron preto e amarelo)
  {
    const [x, y] = vaga("curva", 62, 150, 74, 31, 0);
    poste(x + 31, y + 70, 80);
    forma(chanfro(x + 1, y + 1, 60, 78, 6), "#1c2021");
    forma(chanfro(x + 3, y + 3, 56, 74, 5), AMARELO);
    forma([[x + 12, y + 10], [x + 30, y + 10], [x + 50, y + 40], [x + 30, y + 70], [x + 12, y + 70], [x + 32, y + 40]], PRETO);
  }
  // marco de quilômetro
  {
    const [x, y] = vaga("km", 74, 132, 74, 37, 0);
    poste(x + 37, y + 60, 72, 6);
    forma(chanfro(x + 1, y + 1, 72, 74, 7), "#22282a");
    forma(chanfro(x + 3, y + 3, 68, 70, 6), BRANCO);
    forma(chanfro(x + 6, y + 6, 62, 64, 5), VERDE);
    texto("km", x + 37, y + 24, 24, BRANCO);
    texto("BR", x + 37, y + 50, 30, BRANCO);
  }
  // painéis verdes grandes
  for (const [i, linhas] of (textos.placas.paineis as string[][]).entries()) {
    const [x, y] = vaga(`painel${i}`, 300, 226, 52, 150, 0);
    poste(x + 54, y + 110, 116, 10);
    poste(x + 246, y + 110, 116, 10);
    forma(chanfro(x + 1, y + 1, 298, 146, 14), "#2a3133");
    forma(chanfro(x + 4, y + 4, 292, 140, 13), BRANCO);
    const g = c.createLinearGradient(0, y, 0, y + 146);
    g.addColorStop(0, "#127049");
    g.addColorStop(1, VERDE);
    forma(chanfro(x + 9, y + 9, 282, 130, 10), g);
    texto(linhas[0]!, x + 24, y + 48, 52, BRANCO, "left", 252);
    texto(linhas[1]!, x + 24, y + 102, 44, linhas[1]!.includes("km") ? AMARELO : BRANCO, "left", 252);
  }
  // letreiro da divisa, preso no pórtico
  {
    const [x, y] = vaga("divisa", 420, 92, 46, 210, 0);
    forma(chanfro(x + 1, y + 1, 418, 90, 12), "#2a3133");
    forma(chanfro(x + 4, y + 4, 412, 84, 11), BRANCO);
    forma(chanfro(x + 8, y + 8, 404, 76, 9), VERDE);
    texto(nomeDivisa, x + 210, y + 49, 66, BRANCO, "center", 380);
  }
  // defensa metálica: 5 m por peça, com três postes
  {
    const [x, y] = vaga("defensa", 320, 58, 64, 0, 0);
    for (const k of [18, 124, 230]) {
      c.fillStyle = "#54595b";
      c.fillRect(x + k, y + 16, 12, 42);
      c.fillStyle = "#2f3335";
      c.fillRect(x + k + 9, y + 16, 3, 42);
    }
    const g = c.createLinearGradient(0, y, 0, y + 34);
    for (const [k, cor] of [[0, "#8d9496"], [0.14, "#e6eaea"], [0.3, "#a4abad"], [0.48, "#5f6668"], [0.6, "#c9cfd0"], [0.76, "#989fa1"], [1, "#4f5658"]] as const) g.addColorStop(k, cor);
    c.fillStyle = g;
    c.fillRect(x, y, 320, 34);
    c.fillStyle = "rgba(70,40,20,.22)";
    for (let k = 0; k < 14; k++) c.fillRect(x + ((k * 97) % 316), y + 4 + ((k * 31) % 22), 3 + (k % 3) * 2, 6 + (k % 4) * 2);
    c.fillStyle = "#c81e1e";
    c.fillRect(x + 126, y + 12, 9, 9);
    c.fillStyle = "#ffe9a8";
    c.fillRect(x + 232, y + 12, 9, 9);
  }
  // mureta de concreto da ponte com faixa refletiva
  {
    const [x, y] = vaga("mureta", 320, 92, 64, 0, 0);
    const g = c.createLinearGradient(0, y, 0, y + 92);
    for (const [k, cor] of [[0, "#c9c6bd"], [0.08, "#a9a69d"], [0.55, "#94918a"], [0.62, "#7c7a74"], [1, "#5d5b56"]] as const) g.addColorStop(k, cor);
    c.fillStyle = g;
    c.fillRect(x, y + 16, 320, 76);
    c.fillStyle = "#6c7274";
    c.fillRect(x, y, 320, 6);
    for (const k of [40, 146, 252]) c.fillRect(x + k, y, 7, 18);
    c.fillStyle = "rgba(0,0,0,.35)";
    c.fillRect(x + 318, y + 16, 2, 76);
    c.fillStyle = "rgba(40,36,30,.16)";
    for (let k = 0; k < 20; k++) c.fillRect(x + ((k * 83) % 314), y + 18, 2 + (k % 4), 20 + ((k * 17) % 50));
    c.fillStyle = "#f3c224";
    c.fillRect(x + 150, y + 36, 14, 8);
  }
  // parede do túnel
  {
    const [x, y] = vaga("parede", 256, 200, 40, 0, 0);
    const g = c.createLinearGradient(0, y, 0, y + 200);
    for (const [k, cor] of [[0, "#5b564e"], [0.45, "#8f887b"], [0.62, "#a79f90"], [0.63, "#d8d2c2"], [0.92, "#beb8a8"], [0.925, "#4a4640"], [1, "#35322e"]] as const) g.addColorStop(k, cor);
    c.fillStyle = g;
    c.fillRect(x, y, 256, 200);
    c.fillStyle = "rgba(0,0,0,.22)";
    c.fillRect(x, y, 3, 200);
    c.fillRect(x + 128, y + 126, 2, 58);
    for (let k = 0; k < 24; k++) {
      c.fillStyle = `rgba(20,16,10,${0.03 + (k % 4) * 0.02})`;
      c.fillRect(x + ((k * 53) % 250), y + ((k * 29) % 60), 3 + (k % 5), 40 + ((k * 37) % 110));
    }
    c.fillStyle = "#e6b422";
    c.fillRect(x, y + 178, 256, 6);
  }
  // teto do túnel com luminárias
  {
    const [x, y] = vaga("teto", 256, 128, 20, 0, 0);
    c.fillStyle = "#3b3833";
    c.fillRect(x, y, 256, 128);
    for (let k = 0; k < 18; k++) {
      c.fillStyle = `rgba(0,0,0,${0.05 + (k % 3) * 0.04})`;
      c.fillRect(x + ((k * 71) % 240), y, 6 + (k % 4) * 5, 128);
    }
    c.fillStyle = "rgba(0,0,0,.4)";
    c.fillRect(x, y, 256, 3);
    for (const k of [64, 178]) {
      c.fillStyle = "#ffffff";
      c.fillRect(x + k, y + 40, 14, 48);
    }
  }
  // boca do túnel: morro de pedra com a abertura vazada (44 m de largura)
  {
    const m = 11.5;
    const w = Math.round(44 * m), h = Math.round(19 * m);
    const [x, y] = vaga("boca", w, h, m, w / 2, 0);
    c.save();
    c.beginPath();
    c.moveTo(x, y + h);
    for (let k = 0; k <= 22; k++) {
      const u = k / 22;
      c.lineTo(x + u * w, y + h - (Math.sin(Math.PI * (0.13 + u * 0.74)) * 0.92 + Math.sin(k * 2.3) * 0.03 + 0.04) * h);
    }
    c.lineTo(x + w, y + h);
    c.closePath();
    c.clip();
    // pedra cortada ponto a ponto: camadas inclinadas e capim descendo do alto
    const im = new ImageData(w, h);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const u = i / w, topo = (1 - (Math.sin(Math.PI * (0.13 + u * 0.74)) * 0.92 + 0.04)) * h;
        const n1 = nuvem(i / 46, j / 30, 1), n2 = nuvem(i / 15, j / 8, 2), n3 = nuvem(i / 4, j / 3, 3);
        const camada = nuvem((i + j * 0.5) / 60, (j - i * 0.12) / 5, 4);
        const b = (0.52 + n1 * 0.34 + n2 * 0.22 + n3 * 0.12 + (camada - 0.5) * 0.30) * (1 - (j / h) * 0.16);
        const verde = limitar((26 + n1 * 62 + n2 * 26 - (j - topo) * 1.15) / 22, 0, 1);
        const vb = 0.55 + n2 * 0.45 + n3 * 0.35;
        const q = (j * w + i) * 4;
        im.data[q] = 122 * b * (1 - verde) + 66 * vb * verde;
        im.data[q + 1] = 92 * b * (1 - verde) + 78 * vb * verde;
        im.data[q + 2] = 70 * b * (1 - verde) + 38 * vb * verde;
        im.data[q + 3] = 255;
      }
    const pedra = document.createElement("canvas");
    pedra.width = w;
    pedra.height = h;
    pedra.getContext("2d")!.putImageData(im, 0, 0);
    c.drawImage(pedra, x, y);
    c.restore();
    const cx = x + w / 2, lb = 9.3 * m, ab = 6.7 * m;
    c.fillStyle = "#8d877b";
    c.beginPath();
    c.moveTo(cx - lb - 1.4 * m, y + h);
    c.lineTo(cx - lb - 1.4 * m, y + h - ab * 0.8);
    c.lineTo(cx - lb * 0.72, y + h - ab - 1.3 * m);
    c.lineTo(cx + lb * 0.72, y + h - ab - 1.3 * m);
    c.lineTo(cx + lb + 1.4 * m, y + h - ab * 0.8);
    c.lineTo(cx + lb + 1.4 * m, y + h);
    c.fill();
    c.fillStyle = "rgba(0,0,0,.10)";
    for (let k = 0; k < 26; k++) c.fillRect(cx - lb * 0.72 + ((k * 0.618) % 1) * lb * 1.44, y + h - ab - 1.3 * m, 1 + (k % 3), 5 + (k % 5) * 3);
    c.fillStyle = "#c9c2b2";
    c.fillRect(cx - lb * 0.72, y + h - ab - 1.3 * m, lb * 1.44, 3);
    c.globalCompositeOperation = "destination-out";
    c.fillStyle = "#000";
    c.beginPath();
    c.moveTo(cx - lb, y + h + 1);
    c.lineTo(cx - lb, y + h - ab * 0.62);
    c.lineTo(cx - lb * 0.66, y + h - ab);
    c.lineTo(cx + lb * 0.66, y + h - ab);
    c.lineTo(cx + lb, y + h - ab * 0.62);
    c.lineTo(cx + lb, y + h + 1);
    c.fill();
    c.globalCompositeOperation = "source-over";
  }
  // prédios da cidade: fachada e lateral saem do mesmo desenho
  for (let k = 0; k < 4; k++) {
    const andares = [7, 10, 5, 13][k]!, cols = [5, 4, 7, 4][k]!;
    const w = cols * 26 + 16, h = andares * 22 + 26;
    const [x, y] = vaga(`predio${k}`, w, h, 7.4, w / 2, 0);
    const base = ["#6b6157", "#565b60", "#7a5f4c", "#5c5a57"][k]!;
    c.fillStyle = base;
    c.fillRect(x, y, w, h);
    const sorte = (n: number) => (Math.imul(n * 7919 + k * 104729 + 13, 2654435761) >>> 0) / 4294967296;
    // reboco manchado e escorrido
    for (let q = 0; q < 90; q++) {
      c.fillStyle = sorte(q) < 0.5 ? "rgba(0,0,0,.06)" : "rgba(255,240,220,.045)";
      c.fillRect(x + sorte(q + 200) * w, y + sorte(q + 400) * h, 2 + sorte(q + 600) * 12, 4 + sorte(q + 800) * 34);
    }
    c.fillStyle = "rgba(0,0,0,.30)";
    c.fillRect(x, y, w, 3);
    for (let a = 0; a < andares; a++) {
      c.fillStyle = "rgba(0,0,0,.16)";
      c.fillRect(x, y + 25 + a * 22, w, 2);
      c.fillStyle = "rgba(255,255,255,.07)";
      c.fillRect(x, y + 27 + a * 22, w, 1);
      for (let q = 0; q < cols; q++) {
        const z = sorte(a * 31 + q * 17 + 1000), jx = x + 10 + q * 26, jy = y + 8 + a * 22;
        c.fillStyle = "rgba(0,0,0,.42)";
        c.fillRect(jx - 1, jy - 1, 18, 14);
        c.fillStyle = z < 0.20 ? "#ffd58a" : z < 0.27 ? "#ffeccb" : z < 0.31 ? "#cfe6ff" : "#171c25";
        c.fillRect(jx, jy, 16, 12);
        if (z < 0.31) {
          // cortina e móveis: a janela acesa não é um bloco liso
          c.fillStyle = "rgba(120,60,20,.32)";
          c.fillRect(jx, jy, 3 + z * 14, 12);
          c.fillStyle = "rgba(60,30,10,.25)";
          c.fillRect(jx, jy + 8, 16, 4);
        } else {
          c.fillStyle = "rgba(150,175,210,.16)";
          c.fillRect(jx + 1, jy + 1, 6, 10);
        }
        c.fillStyle = "rgba(0,0,0,.55)";
        c.fillRect(jx + 7.5, jy, 1, 12);
        if (sorte(a * 13 + q * 29 + 3000) < 0.16) {
          c.fillStyle = "#8f9296";
          c.fillRect(jx + 3, jy + 13, 9, 6);
          c.fillStyle = "#4b4e52";
          c.fillRect(jx + 5, jy + 14, 5, 4);
        }
      }
    }
    // térreo com portas de aço e toldo
    c.fillStyle = "rgba(0,0,0,.35)";
    c.fillRect(x, y + h - 19, w, 19);
    for (let q = 0; q < cols; q++) {
      const px = x + 9 + q * 26, z = sorte(q + 5000);
      c.fillStyle = z < 0.35 ? "#ffd890" : "#5d6064";
      c.fillRect(px, y + h - 14, 19, 14);
      c.fillStyle = z < 0.35 ? "rgba(90,50,10,.45)" : "rgba(0,0,0,.28)";
      for (let g = 0; g < 4; g++) c.fillRect(px, y + h - 13 + g * 3.4, 19, 1);
      c.fillStyle = ["#8c3b2c", "#2f6b46", "#a97b22", "#35566f"][Math.floor(z * 4)]!;
      c.fillRect(px - 2, y + h - 18, 23, 4);
    }
  }
  // facho de luz: forte no começo, some para a ponta
  {
    const [x, y] = vaga("facho", 128, 256, 40, 64, 0);
    const im = c.createImageData(128, 256);
    for (let j = 0; j < 256; j++)
      for (let i = 0; i < 128; i++) {
        const v = 1 - j / 255; // 0 = fonte (embaixo)
        const abre = 0.10 + 0.90 * v;
        const u = Math.abs(i / 63.5 - 1) / abre;
        const a = u < 1 ? Math.pow(1 - u * u, 1.6) * Math.pow(1 - v, 1.35) * Math.min(1, v * 14 + 0.15) : 0;
        const p = (j * 128 + i) * 4;
        im.data[p] = im.data[p + 1] = im.data[p + 2] = 255;
        im.data[p + 3] = a * 255;
      }
    c.putImageData(im, x, y);
  }
  // raio de sol, de cima para baixo
  {
    const [x, y] = vaga("raio", 64, 256, 20, 32, 0);
    const im = c.createImageData(64, 256);
    for (let j = 0; j < 256; j++)
      for (let i = 0; i < 64; i++) {
        const u = Math.abs(i / 31.5 - 1), v = j / 255;
        const p = (j * 64 + i) * 4;
        im.data[p] = im.data[p + 1] = im.data[p + 2] = 255;
        im.data[p + 3] = 255 * Math.pow(1 - u, 1.5) * Math.sin(Math.PI * Math.pow(v, 0.7));
      }
    c.putImageData(im, x, y);
  }
  // chama do nitro
  {
    const [x, y] = vaga("chama", 64, 160, 100, 32, 152);
    const im = c.createImageData(64, 160);
    for (let j = 0; j < 160; j++)
      for (let i = 0; i < 64; i++) {
        const v = j / 159, u = Math.abs(i / 31.5 - 1);
        const l = 0.62 * Math.pow(1 - v, 0.7) + 0.05;
        const e = Math.max(0, 1 - u / l), n = Math.max(0, 1 - u / (l * 0.45)) * Math.max(0, 1 - v * 1.5);
        const a = Math.pow(e, 1.3) * Math.pow(1 - v, 0.8);
        const p = (j * 64 + i) * 4;
        im.data[p] = 255 * Math.min(1, 0.25 + n * 1.2);
        im.data[p + 1] = 255 * Math.min(1, 0.55 + n * 0.8);
        im.data[p + 2] = 255;
        im.data[p + 3] = 255 * a;
      }
    c.putImageData(im, x, y);
  }
  // alvo no chão: cantos cortados
  {
    const [x, y] = vaga("alvo", 128, 128, 32, 64, 64);
    c.strokeStyle = "#ffffff";
    c.lineWidth = 9;
    for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      c.beginPath();
      c.moveTo(x + 64 + a * 56, y + 64 + b * 20);
      c.lineTo(x + 64 + a * 56, y + 64 + b * 38);
      c.lineTo(x + 64 + a * 38, y + 64 + b * 56);
      c.lineTo(x + 64 + a * 20, y + 64 + b * 56);
      c.stroke();
    }
    c.fillStyle = "#fff";
    c.fillRect(x + 58, y + 58, 12, 12);
  }
  // seta de chão e X do item apagado
  {
    const [x, y] = vaga("seta", 96, 96, 32, 48, 48);
    forma([[x + 48, y + 6], [x + 88, y + 50], [x + 66, y + 50], [x + 48, y + 30], [x + 30, y + 50], [x + 8, y + 50]], "#fff");
    forma([[x + 48, y + 44], [x + 88, y + 88], [x + 66, y + 88], [x + 48, y + 68], [x + 30, y + 88], [x + 8, y + 88]], "#fff");
    const [a, b] = vaga("xis", 72, 72, 60, 36, -30);
    desenho("fechar", a + 36, b + 36, 70, "#ff3b30");
    const [d, e] = vaga("marca", 84, 60, 60, 42, 0);
    forma([[d + 4, e + 4], [d + 80, e + 4], [d + 42, e + 54]], "#fff");
    forma([[d + 20, e + 13], [d + 64, e + 13], [d + 42, e + 41]], "#d81e1e");
  }
  // adesivos do carro (só enfeite)
  for (let k = 1; k <= 5; k++) {
    const [x, y] = vaga(`adesivo${k}`, 72, 72, 240, 36, 36);
    const m = x + 36, n = y + 36;
    c.beginPath();
    c.arc(m, n, 34, 0, 7);
    c.fillStyle = "#f4f1e6";
    c.fill();
    c.beginPath();
    c.arc(m, n, 30, 0, 7);
    c.fillStyle = ["", "#0e5a3c", "#1d2124", "#2b5f86", "#5a2f7a", "#c33a1c"][k]!;
    c.fill();
    if (k === 1) {
      const p: number[][] = [];
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 10 : 24, a = (i * Math.PI) / 5 - Math.PI / 2;
        p.push([m + Math.cos(a) * r, n + Math.sin(a) * r]);
      }
      forma(p, "#f7c21a");
    } else if (k === 2) forma([[m + 6, n - 24], [m - 14, n + 4], [m - 1, n + 4], [m - 7, n + 24], [m + 14, n - 6], [m + 1, n - 6]], "#f7c21a");
    else if (k === 3) {
      forma([[m - 26, n + 14], [m - 12, n - 8], [m - 2, n - 8], [m + 4, n + 2], [m + 10, n - 14], [m + 18, n - 14], [m + 27, n + 14]], "#f4f1e6");
      forma([[m - 26, n + 14], [m + 27, n + 14], [m + 18, n + 22], [m - 18, n + 22]], "#f29a3c");
    } else if (k === 4) {
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
        c.beginPath();
        c.arc(m + Math.cos(a) * 13, n + Math.sin(a) * 13, 10, 0, 7);
        c.fillStyle = "#ffcf2e";
        c.fill();
      }
      c.beginPath();
      c.arc(m, n, 6, 0, 7);
      c.fillStyle = "#c9601a";
      c.fill();
    } else {
      c.fillStyle = "#fff";
      c.font = '700 44px "Barlow Condensed", sans-serif';
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("14", m, n + 3);
    }
  }
  // cabo do gancho e faixa de cor lisa
  {
    const [x, y] = vaga("cabo", 16, 64, 64, 8, 0);
    const g = c.createLinearGradient(x, 0, x + 16, 0);
    g.addColorStop(0, "#1c1f20");
    g.addColorStop(0.45, "#dfe4e4");
    g.addColorStop(1, "#1c1f20");
    c.fillStyle = g;
    c.fillRect(x, y, 16, 64);
    const [a, b] = vaga("liso", 24, 24, 24, 12, 12);
    c.fillStyle = "#fff";
    c.fillRect(a, b, 24, 24);
    for (const n of ["cabo", "liso"]) {
      const f = fig[n]!;
      const m = 4 / LARG, k = 4 / ALT;
      f.u0 += m; f.u1 -= m; f.v0 += k; f.v1 -= k;
    }
  }
  // bolha da blindagem
  {
    const [x, y] = vaga("bolha", 192, 160, 70, 96, 8);
    const im = c.createImageData(192, 160);
    for (let j = 0; j < 160; j++)
      for (let i = 0; i < 192; i++) {
        const u = i / 95.5 - 1, v = j / 79.5 - 1;
        // oito lados, para combinar com as placas
        const d = Math.max(Math.abs(u), Math.abs(v), (Math.abs(u) + Math.abs(v)) * 0.72);
        const a = d < 1 ? Math.pow(d, 7) * 0.9 + 0.07 + (Math.abs(d - 0.95) < 0.02 ? 0.4 : 0) : 0;
        const p = (j * 192 + i) * 4;
        im.data[p] = im.data[p + 1] = im.data[p + 2] = 255;
        im.data[p + 3] = 255 * Math.min(1, a) * Math.min(1, (1 - d) * 30);
      }
    c.putImageData(im, x, y);
  }
  void VERDE_ESC;
  return { tela, fig };
}
