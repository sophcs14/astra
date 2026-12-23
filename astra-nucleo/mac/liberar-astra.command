#!/bin/bash
# Tira a "quarentena" do macOS da Astra (o que causa o aviso "o arquivo esta danificado"). So mexe no Astra.app; nao usa senha.
# Se o macOS barrar ESTE arquivo: botao direito > Abrir. Ou cole no Terminal:  xattr -cr /Applications/Astra.app
AQUI="$(cd "$(dirname "$0")" && pwd)"; APP="/Applications/Astra.app"; [ -d "$APP" ] || APP="$AQUI/Astra.app"
[ -d "$APP" ] || { osascript -e 'display alert "Astra" message "Nao achei o Astra.app. Arraste-o para Aplicativos e rode de novo."'; exit 1; }
xattr -cr "$APP" && codesign --force --deep --sign - "$APP" 2>/dev/null; open "$APP"
