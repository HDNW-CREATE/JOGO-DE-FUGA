// Monta o fuga-na-serra.zip: código, imagens, testes e a versão pronta. Sem node_modules, senhas, banco de dados nem histórico do Git.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { deflateRawSync } from "node:zlib";
import { calcular, guardada, RAIZ } from "./impressao.mjs";

const PASTAS_FORA = new Set(["node_modules", ".git", "test-results", "playwright-report", "blob-report", ".vite", "__pycache__", ".idea", ".vscode", ".claude"]);
const FORA = (f) => /\.(zip|log|pyc|pem|key|crt|db|db-wal|db-shm|sqlite|tmp|bak|swp|tsbuildinfo)$/i.test(f) || /^\.env/i.test(f) || /^(\.DS_Store|Thumbs\.db|desktop\.ini)$/i.test(f);

if (!existsSync(join(RAIZ, "apps/servidor/dist/servidor.mjs")) || guardada() !== calcular()) {
  console.error("A versão montada está velha. Rode antes: npm run montar");
  process.exit(1);
}
const TABELA = new Uint32Array(256).map((_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc = (b) => {
  let c = 0xffffffff;
  for (const x of b) c = TABELA[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const arquivos = [];
(function andar(d) {
  for (const f of readdirSync(d).sort()) {
    const p = join(d, f), s = statSync(p);
    if (s.isDirectory()) { if (!PASTAS_FORA.has(f) && p !== join(RAIZ, "dados")) andar(p); } else if (!FORA(f)) arquivos.push(p);
  }
})(RAIZ);

const agora = new Date();
const hora = (agora.getHours() << 11) | (agora.getMinutes() << 5) | (agora.getSeconds() >> 1);
const dia = ((agora.getFullYear() - 1980) << 9) | ((agora.getMonth() + 1) << 5) | agora.getDate();
const partes = [], indice = [];
let pos = 0;
for (const p of arquivos) {
  const nome = Buffer.from("fuga-na-serra/" + relative(RAIZ, p).replaceAll("\\", "/"));
  let dado = readFileSync(p);
  // o .bat precisa do fim de linha do Windows; o .sh, do fim de linha do Linux
  if (p.endsWith(".bat")) dado = Buffer.from(dado.toString("utf8").replace(/\r?\n/g, "\r\n"));
  else if (p.endsWith(".sh")) dado = Buffer.from(dado.toString("utf8").replaceAll("\r\n", "\n"));
  const menor = deflateRawSync(dado, { level: 9 }), usa = menor.length < dado.length ? menor : dado, metodo = usa === menor ? 8 : 0, soma = crc(dado);
  const modo = p.endsWith(".sh") ? 0o100755 : 0o100644;
  const c = Buffer.alloc(30);
  c.writeUInt32LE(0x04034b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(0x0800, 6); c.writeUInt16LE(metodo, 8); c.writeUInt16LE(hora, 10); c.writeUInt16LE(dia, 12);
  c.writeUInt32LE(soma, 14); c.writeUInt32LE(usa.length, 18); c.writeUInt32LE(dado.length, 22); c.writeUInt16LE(nome.length, 26);
  const i = Buffer.alloc(46);
  i.writeUInt32LE(0x02014b50, 0); i.writeUInt16LE((3 << 8) | 20, 4); i.writeUInt16LE(20, 6); i.writeUInt16LE(0x0800, 8); i.writeUInt16LE(metodo, 10); i.writeUInt16LE(hora, 12); i.writeUInt16LE(dia, 14);
  i.writeUInt32LE(soma, 16); i.writeUInt32LE(usa.length, 20); i.writeUInt32LE(dado.length, 24); i.writeUInt16LE(nome.length, 28);
  i.writeUInt32LE((modo << 16) >>> 0, 38); i.writeUInt32LE(pos, 42);
  partes.push(c, nome, usa);
  indice.push(i, nome);
  pos += 30 + nome.length + usa.length;
}
const tamIndice = indice.reduce((a, b) => a + b.length, 0), fim = Buffer.alloc(22);
fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(arquivos.length, 8); fim.writeUInt16LE(arquivos.length, 10); fim.writeUInt32LE(tamIndice, 12); fim.writeUInt32LE(pos, 16);
const saida = process.argv[2] ?? join(RAIZ, "fuga-na-serra.zip");
writeFileSync(saida, Buffer.concat([...partes, ...indice, fim]));
console.log(`${saida}: ${arquivos.length} arquivos, ${(statSync(saida).size / 1048576).toFixed(1)} MB`);
