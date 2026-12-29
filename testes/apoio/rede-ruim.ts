/**
 * Um caminho de rede ruim entre o navegador e o servidor, só para testes.
 * Cada pacote demora metade do atraso para ir e metade para voltar, com oscilação. O WebSocket usa TCP: um pacote
 * perdido precisa ser mandado de novo e segura todos os que vêm atrás. É isso que `perda` imita.
 */
import { createServer, connect, type Socket } from "node:net";

export interface RedeRuim { porta: number; perdidos: () => number; total: () => number; cair: () => void; fechar: () => void }
export function redeRuim(porta: number, destino: number, op: { atraso: number; oscila: number; perda: number }): Promise<RedeRuim> {
  let perdidos = 0, total = 0;
  const abertos = new Set<Socket>();
  const s = createServer({ allowHalfOpen: true }, (a) => {
    const b = connect({ port: destino, host: "127.0.0.1", allowHalfOpen: true });
    for (const [de, para] of [[a, b], [b, a]] as const) {
      abertos.add(de);
      de.setNoDelay(true);
      // fila única por direção: o TCP sempre entrega em ordem
      const fila: { quando: number; f: () => void }[] = [];
      let livreEm = 0, andando = false;
      const andar = (): void => {
        while (fila[0] && fila[0].quando <= Date.now()) fila.shift()!.f();
        andando = !!fila[0];
        if (fila[0]) setTimeout(andar, Math.max(1, fila[0].quando - Date.now()));
      };
      const enviar = (f: () => void, perde: boolean): void => {
        let quando = Date.now() + op.atraso / 2 + Math.random() * op.oscila;
        if (perde) quando += op.atraso + 200; // tempo de perceber a falta e mandar de novo
        livreEm = Math.max(livreEm, quando);
        fila.push({ quando: livreEm, f });
        if (!andando) { andando = true; andar(); }
      };
      de.on("data", (d) => {
        total++;
        const perde = Math.random() < op.perda;
        if (perde) perdidos++;
        enviar(() => { if (!para.destroyed) para.write(d); }, perde);
      });
      de.on("end", () => enviar(() => para.end(), false));
      de.on("error", () => para.destroy());
      de.on("close", () => { abertos.delete(de); enviar(() => para.end(), false); });
    }
  });
  return new Promise((r) => s.listen(porta, "127.0.0.1", () => r({
    porta, perdidos: () => perdidos, total: () => total,
    cair: () => { for (const q of abertos) q.destroy(); },
    fechar: () => { for (const q of abertos) q.destroy(); s.close(); },
  })));
}
