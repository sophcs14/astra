@echo off
rem Estudio 2D com FFDec (SWF antigo), proxy do Ollama e puppets baixados. Servidor so em 127.0.0.1 (nao mexe em antivirus nem Firewall).
rem Na primeira vez abre o Diagnostico (#diagnostico), que testa tudo e instala o que faltar com 1 clique.
cd /d "%~dp0.."
set ALVO=http://127.0.0.1:8738/
if not exist "%LOCALAPPDATA%\Astra\.diag-feito" ( set ALVO=http://127.0.0.1:8738/#diagnostico & mkdir "%LOCALAPPDATA%\Astra" 2>nul & echo 1>"%LOCALAPPDATA%\Astra\.diag-feito" )
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start "" %ALVO%"
where node >nul 2>&1 || call "%~dp0Instalar FFDec e dependencias.cmd"
set NODE=node
where node >nul 2>&1 || if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set NODE=%LOCALAPPDATA%\Programs\nodejs\node.exe
"%NODE%" mac-web\servir.js
pause
