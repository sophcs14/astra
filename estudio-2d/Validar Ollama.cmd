@echo off
rem Abre a validacao do Ollama (IA local de poses) so neste computador (porta 8750). Nao instala nada.
rem Antes: o Ollama precisa estar aberto e ter um modelo (ex.: no Terminal: ollama pull qwen2.5:3b - isso baixa o modelo, so com a sua decisao).
cd /d "%~dp0"
powershell -NoProfile -Command "try{$t=Invoke-RestMethod http://127.0.0.1:11434/api/tags -TimeoutSec 3; 'Ollama aberto. Modelos: ' + (($t.models|%%{$_.name}) -join ', ')}catch{'AVISO: o Ollama nao respondeu em 127.0.0.1:11434. Abra o Ollama e rode de novo.'}"
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start "" http://127.0.0.1:8750/validar-ollama.html"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0servir.ps1"
