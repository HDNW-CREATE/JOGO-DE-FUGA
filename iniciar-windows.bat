@echo off
chcp 65001 >nul
title Fuga na Serra
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Falta instalar o Node.js.
  echo  1. Vou abrir o site https://nodejs.org
  echo  2. Baixe a versao LTS e instale, clicando em Avancar ate o fim.
  echo  3. Feche esta janela e clique de novo em iniciar-windows.bat
  echo.
  start "" https://nodejs.org/pt
  pause
  exit /b 1
)
node ferramentas\iniciar.mjs
echo.
echo  O jogo foi fechado.
pause
