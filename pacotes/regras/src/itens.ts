import { B } from "./balance.ts";
import type { Mundo } from "./mundo.ts";
import { ITENS } from "./tipos.ts";
import type { Veiculo } from "./veiculo.ts";

/** Usa o item guardado no espaço `i`. Devolve true se funcionou. */
export function usarItem(m: Mundo, v: Veiculo, i: number): boolean {
  const tipo = v.itens()[i] ?? 0;
  if (!tipo) return false;
  const I = B.itens;
  const nome = ITENS[tipo]!;
  switch (nome) {
    case "blindagem":
      v.tBlind = I.blindagem;
      break;
    case "reparo":
      if (v.resist >= v.dados.resistencia) {
        m.evento("negado", v.id, 1, 0, v.s, v.x);
        return false;
      }
      v.resist = Math.min(v.dados.resistencia, v.resist + I.reparo);
      m.evento("reparou", v.id, I.reparo, 0, v.s, v.x);
      break;
    case "fumaca":
      v.tFumaca = I.fumaca;
      break;
    case "oleo":
      m.criarDinamico("oleo", v.s - 5, v.x, I.oleo, 0.15, v.id);
      break;
    case "pulso": {
      let n = 0;
      for (const p of m.veiculos) {
        if (p.fug || !p.vivo || p.tBlindTat > 0) continue;
        if (Math.abs(p.s - v.s) > I.pulsoAlcance) continue;
        p.tSemPoder = I.pulsoTempo;
        p.tTurbo = 0;
        p.tToque = p.tPulso = p.tGanchoAviso = 0;
        if (p.tGancho > 0) m.soltarGancho(p, 2);
        n++;
      }
      v.pontos += n * 40;
      break;
    }
    case "ima":
      v.tIma = I.ima;
      break;
    case "todoTerreno":
      v.tTodoTerreno = I.todoTerreno;
      v.tLama = v.tAqua = 0;
      break;
    case "bloqueador":
      v.tBloqueador = I.bloqueador;
      break;
    case "isca":
      v.tIsca = I.isca;
      break;
    case "reforcado":
      v.reforcado = 1;
      break;
    case "reflexo":
      v.tReflexo = m.op.online ? I.reflexoOnline : I.reflexoSolo;
      break;
    default:
      return false;
  }
  v.porItem(i, 0);
  v.pontos += B.pontos.item;
  m.evento("usou", v.id, tipo, i, v.s, v.x);
  return true;
}
