// Para quem vai mexer no código: servidor e página recarregam sozinhos quando um arquivo muda.
import { spawn } from "node:child_process";
import { RAIZ } from "./impressao.mjs";

const node = process.execPath;
const filhos = [
  spawn(node, ["--disable-warning=ExperimentalWarning", "--watch-path=apps/servidor/src", "--watch-path=pacotes/regras/src", "--import", "tsx", "apps/servidor/src/principal.ts"], { cwd: RAIZ, stdio: "inherit", env: { ...process.env, PORT: "3000" } }),
  spawn(node, ["node_modules/vite/bin/vite.js", "apps/cliente"], { cwd: RAIZ, stdio: "inherit" }),
];
console.log("\n  Página que recarrega sozinha: http://localhost:5173\n  Painel de ajustes visuais:    http://localhost:5173/?debug=1\n");
const parar = () => { for (const f of filhos) f.kill(); };
for (const f of filhos) f.on("exit", () => { parar(); process.exit(); });
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, parar);
