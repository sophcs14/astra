@echo off
rem Estudio 2D com FFDec (SWF antigo), proxy do Ollama e puppets baixados. Servidor so em 127.0.0.1 (nao mexe em antivirus nem Firewall).
cd /d "%~dp0.."
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start "" http://127.0.0.1:8738/"
node mac-web\servir.js
