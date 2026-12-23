@echo off
rem Prepara o Node portatil (oficial, com autorizacao ja dada por voce) e valida a autonomia com o Qwen REAL. Nao mexe em antivirus nem firewall.
cd /d "%~dp0"
if not exist "..\ferramentas\node\node.exe" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0preparar-node.ps1" -Sim
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0testar-ponte.ps1"
set "NODE=..\ferramentas\node\node.exe"
if not exist "%NODE%" set "NODE=node"
echo.
echo Validando com o Qwen real (Ollama precisa estar ligado e o Minecraft fechado)...
"%NODE%" autonomia\validar-real.js
echo.
echo Relatorio salvo em dados\autonomia\validacao-real.json
pause
