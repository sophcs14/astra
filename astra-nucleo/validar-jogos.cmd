@echo off
rem Desafios de jogos da Astra (Godot, Roblox/Luau e Minecraft/Java) com as ferramentas REAIS do Ally e o Qwen real.
rem Passo 1: confere cada desafio (o comeco tem de FALHAR e a solucao de referencia tem de PASSAR) usando Godot/Luau/javac de verdade.
rem Passo 2: a IA local resolve os desafios numa copia isolada; a aprovacao so vale com os testes de comportamento escondidos passando.
rem Uso: validar-jogos.cmd              (niveis 1 a 3; leva um tempo)
rem      validar-jogos.cmd --nivel-max 5   |   validar-jogos.cmd --lang godot   |   validar-jogos.cmd --id l4
rem Nao mexe em antivirus nem firewall. Feche o Minecraft antes. A parada de emergencia (dados\controle\PARAR) vale a qualquer momento.
cd /d "%~dp0"
if not exist "..\ferramentas\node\node.exe" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0preparar-node.ps1" -Sim
)
set "NODE=..\ferramentas\node\node.exe"
if not exist "%NODE%" set "NODE=node"
echo.
echo [1/2] Conferindo os desafios com as ferramentas reais...
"%NODE%" autonomia\astra-auto.js desafios validar %*
if errorlevel 1 (
  echo.
  echo ATENCAO: algum desafio nao passou na conferencia. Mande o relatorio em dados\autonomia\desafios-*.json para corrigir o desafio.
)
echo.
echo [2/2] A IA local resolvendo os desafios (Ollama precisa estar ligado)...
set "ARGS=%*"
if "%ARGS%"=="" set "ARGS=--nivel-max 3"
"%NODE%" autonomia\astra-auto.js desafios rodar %ARGS%
echo.
echo Relatorios em dados\autonomia\desafios-*.json (autonomia, tokens, tentativas, reparos, qualidade do codigo e desempenho dos testes).
pause
