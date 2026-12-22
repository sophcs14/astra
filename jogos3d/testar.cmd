@echo off
rem Teste da integracao Blender -> Godot: gera o modelo no Blender (sem janela), importa no Godot e confere a animacao.
rem So grava dentro de jogos3d\teste-godot. Nao usa a rede.
cd /d "%~dp0"
set B=%~dp0..\ferramentas\blender\blender-5.3.1-windows-x64\blender.exe
set G=%~dp0..\ferramentas\godot\Godot_v4.8-stable_win64_console.exe
"%B%" --background --factory-startup --python blender\gerar_modelo.py -- teste-godot\modelos\personagem.glb 2>nul | findstr ASTRA
"%G%" --headless --path teste-godot --import >nul 2>&1
"%G%" --headless --path teste-godot 2>nul | findstr ASTRA
"%G%" --path teste-godot --resolution 960x540 res://foto.tscn 2>nul | findstr ASTRA
echo.
echo Foto da cena: teste-godot\foto.png
pause
