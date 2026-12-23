@echo off
rem Instala Java, Node.js e FFDec (fontes oficiais), perguntando antes de cada passo. Nao mexe em antivirus nem Firewall.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar-ffdec.ps1"
pause
