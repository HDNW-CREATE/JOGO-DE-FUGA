import "@fontsource/barlow-condensed/500.css";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-semi-condensed/500.css";
import "./estilo/base.css";
import "./estilo/telas.css";
import "./estilo/pc.css";
import "./estilo/celular.css";
import { App } from "./app.ts";
import { T } from "./textos/texto.ts";

// nada de zoom, seleção ou menu de toque longo por cima do jogo
document.addEventListener("gesturestart", (e) => e.preventDefault());
document.addEventListener("contextmenu", (e) => { if (!(e.target instanceof HTMLInputElement)) e.preventDefault(); });
document.addEventListener("dblclick", (e) => e.preventDefault());
document.addEventListener("touchmove", (e) => { if (!(e.target instanceof Element && e.target.closest(".rolagem, input"))) e.preventDefault(); }, { passive: false });

const app = new App(document.getElementById("tela") as HTMLCanvasElement, document.getElementById("jogo")!);
app.abrir().catch((e: unknown) => {
  console.error(e);
  const i = document.getElementById("inicio");
  if (!i) return;
  const arquivo = /\d{3}$|fetch|load|network|abort|decode/i.test(String((e as Error)?.message));
  i.querySelector(".carga-t")!.textContent = arquivo ? T.abertura.erroArquivo : T.abertura.erroGrafico;
  const b = document.createElement("button");
  b.className = "bt forte";
  b.textContent = T.abertura.tentar;
  b.onclick = () => location.reload();
  i.querySelector(".carga")!.append(b);
});
