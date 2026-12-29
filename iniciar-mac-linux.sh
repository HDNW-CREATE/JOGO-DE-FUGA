#!/bin/sh
# Abre o jogo no Mac e no Linux. No Terminal:  sh iniciar-mac-linux.sh
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo
  echo "  Falta instalar o Node.js."
  echo "  Baixe a versão LTS em https://nodejs.org, instale e rode este arquivo de novo."
  echo
  exit 1
fi
exec node ferramentas/iniciar.mjs
