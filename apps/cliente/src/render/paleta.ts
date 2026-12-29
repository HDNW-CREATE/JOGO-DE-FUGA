import { suave, type Pista } from "@fuga/regras";
import dados from "../dados/trechos.json";

type Bruto = (typeof dados.trechos)[number];
const NUMEROS = (t: Bruto): number[] => [
  ...t.solCor, t.solLado, t.solAltura, t.solTela, t.solTamanho, t.solHalo, ...t.amb, ...t.nevoaCor, ...t.nevoa, ...t.ceuAlto, ...t.ceuMeio, ...t.ceuBaixo,
  ...t.nuvem, ...t.nuvemCor, ...t.gramaA, ...t.gramaB, ...t.terra, ...t.rocha, ...t.grade, ...t.sombra, ...t.luz, t.brilho, t.vinheta, t.farol,
];
const TAB = dados.trechos.map((t) => Float32Array.from(NUMEROS(t)));
export const FUNDOS = dados.trechos.map((t) => t.fundo);
export const CAMADAS = dados.trechos.map((t) => t.camadas);

/** Luz do momento. Tudo muda devagar de um trecho para o outro. */
export class Paleta {
  readonly v = new Float32Array(TAB[0]!.length);
  a = 0; // trecho atual do fundo
  b = 0; // próximo
  mix = 0; // mistura entre os fundos
  readonly solCor = this.v.subarray(0, 3);
  readonly amb = this.v.subarray(8, 11);
  readonly nevoaCor = this.v.subarray(11, 14);
  readonly nevoa = this.v.subarray(14, 18);
  readonly alto = this.v.subarray(18, 21);
  readonly meio = this.v.subarray(21, 24);
  readonly baixo = this.v.subarray(24, 27);
  readonly nuvem = this.v.subarray(27, 30);
  readonly nuvemCor = this.v.subarray(30, 33);
  readonly gramaA = this.v.subarray(33, 36);
  readonly gramaB = this.v.subarray(36, 39);
  readonly terra = this.v.subarray(39, 42);
  readonly rocha = this.v.subarray(42, 45);
  readonly grade = this.v.subarray(45, 49);
  readonly sombra = this.v.subarray(49, 52);
  readonly luz = this.v.subarray(52, 55);
  get solLado(): number { return this.v[3]!; }
  get solAltura(): number { return this.v[4]!; }
  get solTela(): number { return this.v[5]!; }
  get solTamanho(): number { return this.v[6]!; }
  get solHalo(): number { return this.v[7]!; }
  get noite(): number { return this.v[17]!; }
  get brilho(): number { return this.v[55]!; }
  get vinheta(): number { return this.v[56]!; }
  get farol(): number { return this.v[57]!; }

  atualizar(p: Pista, s: number, forcar = -1): void {
    const L = p.comprimento / 4;
    let a = forcar, b = forcar, t = 0;
    if (forcar < 0) {
      const larg = Math.min(L * 0.5, 850);
      const f = s / L;
      const i = Math.max(0, Math.min(3, Math.floor(f)));
      a = b = i;
      const meio = s - Math.round(f) * L; // distância até a divisa entre trechos mais perto
      const k = Math.round(f);
      if (k >= 1 && k <= 3 && Math.abs(meio) < larg / 2) {
        a = k - 1;
        b = k;
        t = suave(-larg / 2, larg / 2, meio);
      }
    }
    this.a = a;
    this.b = b;
    this.mix = t;
    const A = TAB[a]!, B = TAB[b]!, v = this.v;
    for (let i = 0; i < v.length; i++) v[i] = A[i]! + (B[i]! - A[i]!) * t;
  }
}
