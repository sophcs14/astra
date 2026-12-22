@echo off
rem Abre o Estudio 2D so neste computador (porta 8750). Feche esta janela para encerrar.
cd /d "%~dp0"
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start "" http://127.0.0.1:8750/"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0servir.ps1"
