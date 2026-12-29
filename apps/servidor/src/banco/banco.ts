import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";

export interface Partida {
  apelido: string;
  lado: "fugitivo" | "policia";
  resultado: "venceu" | "perdeu";
  pontos: number;
  tempo: number;
  distancia: number;
  modo: string;
}
export interface Banco {
  guardar(p: Partida): void;
  ranking(lado: string): unknown[];
  fechar(): void;
  tipo: string;
}
interface Preparada { run(...a: unknown[]): unknown; all(...a: unknown[]): unknown[] }
interface Motor { exec(sql: string): void; prepare(sql: string): Preparada; close(): void }

/** Abre o SQLite do próprio Node. Se não existir, tenta better-sqlite3; se também não, guarda só na memória. */
export async function abrirBanco(arquivo: string): Promise<Banco> {
  // no código-fonte o SQL fica ao lado; no servidor montado, dentro da pasta banco
  const locais = [new URL("./esquema.sql", import.meta.url), new URL("./banco/esquema.sql", import.meta.url)];
  const sql = readFileSync(locais.find((u) => existsSync(u))!, "utf8");
  let motor: Motor | null = null;
  let tipo = "memória";
  try {
    if (arquivo !== ":memory:") mkdirSync(dirname(arquivo), { recursive: true });
    const { DatabaseSync } = await import("node:sqlite");
    motor = new DatabaseSync(arquivo) as unknown as Motor;
    tipo = "node:sqlite";
  } catch {
    try {
      const nome = "better-sqlite3";
      const M = (await import(nome)) as { default: new (f: string) => Motor };
      motor = new M.default(arquivo);
      tipo = nome;
    } catch {
      motor = null;
    }
  }
  if (!motor) {
    const lista: (Partida & { data: number })[] = [];
    return {
      tipo,
      guardar: (p) => void lista.push({ ...p, data: Date.now() }),
      ranking: (lado) => lista.filter((p) => p.lado === lado).sort((a, b) => b.pontos - a.pontos).slice(0, 50),
      fechar: () => undefined,
    };
  }
  motor.exec("PRAGMA journal_mode = WAL;");
  motor.exec(sql);
  const ins = motor.prepare("INSERT INTO partidas (apelido, lado, resultado, pontos, tempo, distancia, modo, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  const sel = motor.prepare("SELECT apelido, resultado, pontos, tempo, distancia, data FROM melhores_semana WHERE lado = ? ORDER BY pontos DESC LIMIT 50");
  return {
    tipo,
    guardar: (p) => void ins.run(p.apelido, p.lado, p.resultado, Math.max(0, Math.round(p.pontos)), p.tempo, Math.round(p.distancia), p.modo, Date.now()),
    ranking: (lado) => sel.all(lado),
    fechar: () => motor.close(),
  };
}
