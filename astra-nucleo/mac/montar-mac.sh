#!/bin/bash
# Monta Astra.app e Astra-1.0.0.dmg NO MAC (Apple Silicon ou Intel). Nao instala nada e nao usa senha de administrador.
# Precisa das Ferramentas de Linha de Comando da Apple (swiftc, sips, iconutil, hdiutil, codesign): xcode-select --install
set -e
cd "$(dirname "$0")"
MAC="$(pwd)"; N="$(cd .. && pwd)"; EL="$(cd ../.. && pwd)"
command -v swiftc >/dev/null || { echo "Falta o swiftc. Rode: xcode-select --install"; exit 1; }
OUT="$MAC/saida"; APP="$OUT/Astra.app"; RES="$APP/Contents/Resources/EclipseLink"
rm -rf "$OUT"; mkdir -p "$APP/Contents/MacOS" "$RES"

echo "1/5 janela nativa"
swiftc -O AstraJanela.swift -o "$APP/Contents/MacOS/AstraJanela" -framework Cocoa -framework WebKit
cp Astra "$APP/Contents/MacOS/Astra"; chmod +x "$APP/Contents/MacOS/Astra" "$APP/Contents/MacOS/AstraJanela"
cp Info.plist "$APP/Contents/Info.plist"

echo "2/5 codigo da Astra (sem dados, backups, projetos nem programas do Windows)"
rsync -a --exclude dados --exclude backup --exclude 'Astra*.exe' --exclude lancador --exclude mac --exclude projetos.json "$N/" "$RES/astra-nucleo/"
rsync -a "$EL/estudio-2d/" "$RES/estudio-2d/"
[ -d "$EL/modelos" ] && rsync -a "$EL/modelos/" "$RES/modelos/"; [ -d "$EL/jogos3d/modelo-godot" ] && mkdir -p "$RES/jogos3d" && rsync -a "$EL/jogos3d/modelo-godot" "$RES/jogos3d/"; [ -d "$EL/roblox/modelo-roblox" ] && mkdir -p "$RES/roblox" && rsync -a "$EL/roblox/modelo-roblox" "$RES/roblox/"

echo "3/5 icone"
mkdir -p "$OUT/astra.iconset"; sips -s format png "$N/astra.ico" --out "$OUT/base.png" >/dev/null
for s in 16 32 128 256 512; do
  sips -z $s $s "$OUT/base.png" --out "$OUT/astra.iconset/icon_${s}x${s}.png" >/dev/null
  sips -z $((s*2)) $((s*2)) "$OUT/base.png" --out "$OUT/astra.iconset/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$OUT/astra.iconset" -o "$APP/Contents/Resources/astra.icns"; rm -rf "$OUT/astra.iconset" "$OUT/base.png"

echo "4/5 assinatura local (ad hoc)"
xattr -cr "$APP"; codesign --force --deep --sign - "$APP"; codesign --verify "$APP"

echo "5/5 imagem de disco"
cp "$MAC/LEIA-ME-MAC.txt" "$OUT/"
mkdir -p "$OUT/dmg"; cp -R "$APP" "$OUT/dmg/"; cp "$MAC/LEIA-ME-MAC.txt" "$MAC/preparar-node-mac.sh" "$MAC/liberar-astra.command" "$OUT/dmg/"; ln -s /Applications "$OUT/dmg/Aplicativos"
hdiutil create -volname "Astra 1.0.0" -srcfolder "$OUT/dmg" -ov -format UDZO "$OUT/Astra-1.0.0.dmg" >/dev/null; rm -rf "$OUT/dmg"
shasum -a 256 "$OUT/Astra-1.0.0.dmg"
xattr -cr "$APP" "$OUT/Astra-1.0.0.dmg" 2>/dev/null
echo "Pronto: $OUT/Astra-1.0.0.dmg  (arraste a Astra para Aplicativos)"
echo "SEM AVISO de arquivo danificado: neste Mac que montou, use direto: cp -R \"$APP\" /Applications  (nada foi baixado, entao nao ha quarentena)."
echo "Em OUTRO Mac (AirDrop/download): rode liberar-astra.command (botao direito > Abrir) ou: xattr -cr /Applications/Astra.app"
