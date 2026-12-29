// Abre o jogo: confere o Node, monta de novo se o código mudou, liga o servidor e abre o navegador.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { calcular, guardada, RAIZ } from "./impressao.mjs";

const [maior, menor] = process.versions.node.split(".").map(Number);
if (maior < 22 || (maior === 22 && menor < 13)) {
  console.error(`\nSeu Node.js é a versão ${process.versions.node}. O jogo precisa da 22.13 ou mais nova.\nBaixe a versão LTS em https://nodejs.org, instale e tente de novo.\n`);
  process.exit(1);
}
const SERVIDOR = join(RAIZ, "apps/servidor/dist/servidor.mjs"), PAGINA = join(RAIZ, "apps/cliente/dist/index.html");
const janela = process.platform === "win32";
function npm(args, aviso) {
  console.log(`\n${aviso}`);
  const r = spawnSync("npm", args, { cwd: RAIZ, stdio: "inherit", shell: janela });
  if (r.status !== 0) {
    console.error("\nNão deu certo. Confira a internet e tente de novo. Veja também a parte de problemas no LEIA-ME.md.\n");
    process.exit(1);
  }
}
try {
  JSON.parse(readFileSync(join(RAIZ, "configuracao.json"), "utf8"));
} catch (e) {
  console.error(`\nO arquivo configuracao.json está com algum erro de escrita: provavelmente falta uma vírgula, uma aspa ou uma chave.\nDetalhe: ${e.message}\n`);
  process.exit(1);
}
const pronto = existsSync(SERVIDOR) && existsSync(PAGINA);
if (!pronto || guardada() !== calcular()) {
  console.log(pronto ? "O código mudou desde a última vez: vou montar o jogo de novo." : "Primeira vez: vou montar o jogo.");
  if (!existsSync(join(RAIZ, "node_modules/vite"))) npm(["ci", "--no-audit", "--no-fund"], "Baixando as bibliotecas (precisa de internet, leva um ou dois minutos)...");
  npm(["run", "montar"], "Montando o jogo...");
}

/** a porta está livre em todas as redes deste computador? */
const livre = (porta) => new Promise((ok) => {
  const s = createServer();
  s.once("error", () => ok(false));
  s.listen(porta, () => s.close(() => ok(true)));
});
let porta = Number(process.env.PORT ?? 3000);
if (!process.env.PORT) while (!(await livre(porta)) && porta < 3020) porta++;

const filho = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", SERVIDOR], { cwd: RAIZ, env: { ...process.env, PORT: String(porta) }, stdio: ["inherit", "inherit", "inherit", "ipc"] });
filho.on("message", (m) => {
  if (m !== "pronto" || process.env.NAO_ABRIR) return;
  const url = `http://localhost:${porta}`;
  const [cmd, args] = janela ? ["cmd", ["/c", "start", "", url]] : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  const n = spawn(cmd, args, { stdio: "ignore", detached: true });
  n.on("error", () => console.log(`  Abra o navegador neste endereço: ${url}\n`));
  n.unref();
});
filho.on("exit", (c) => process.exit(c ?? 0));
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => filho.kill(s));
