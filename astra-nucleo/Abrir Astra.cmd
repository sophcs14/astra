@echo off
rem Abre o app da Astra (projetos, conversa, jogos, estudios) so neste computador (localhost) e o modelo local. Feche esta janela para encerrar.
rem Nao muda nada no Windows. Os projetos so mudam quando voce revisa e clica em "Aplicar". Painel antigo: http://localhost:8737/painel.html
cd /d "%~dp0"
start "Astra - modelo local" /min powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0ligar-modelo.ps1"
start "" /b cmd /c "timeout /t 4 /nobreak >nul & start "" http://localhost:8737/"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0servidor.ps1"
