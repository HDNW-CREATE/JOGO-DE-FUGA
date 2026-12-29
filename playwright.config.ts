import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

// usa o Chromium já instalado, se houver; senão, o do Playwright (npx playwright install chromium)
const pronto = ["/opt/pw-browsers/chromium"].find((p) => existsSync(p));
export default defineConfig({
  testDir: "testes/navegador",
  timeout: 90000,
  workers: 3,
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3800",
    launchOptions: {
      ...(pronto ? { executablePath: pronto } : {}),
      args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"],
    },
  },
  webServer: { command: "node --disable-warning=ExperimentalWarning --import tsx testes/apoio/servidor.ts", url: "http://127.0.0.1:3800/api/saude", env: { PORT: "3800", BANCO: ":memory:" }, timeout: 20000 },
});
