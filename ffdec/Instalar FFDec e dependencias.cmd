@echo off
rem Instala Java, Node.js e FFDec (fontes oficiais), com a sua autorizacao ja dada (-Sim). Nao mexe em antivirus nem Firewall.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar-ffdec.ps1" -Sim
pause
