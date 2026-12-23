#!/bin/bash
# Monta o Astra.app NESTE Mac (compilacao local). Nao instala nada, nao usa senha, nao mexe em /Applications nem apaga nada seu:
# cada montagem vai para uma pasta nova em saida/. NAO remove quarentena e NAO mexe no Gatekeeper.
# Assinatura: ad hoc (gratuita, ferramenta da Apple) ou, se voce tiver, um certificado de assinatura local seu:
#   ASTRA_ASSINATURA="Nome do certificado" bash montar-mac.sh      (padrao: "-" = ad hoc)
# Precisa das Ferramentas de Linha de Comando da Apple (swiftc, lipo, codesign, hdiutil): xcode-select --install
set -euo pipefail
cd "$(dirname "$0")"
MAC="$(pwd)"; N="$(cd .. && pwd)"; EL="$(cd ../.. && pwd)"; ID="${ASTRA_ASSINATURA:--}"; VER="$(sed -n 's/.*"versao"[^"]*"\([0-9.]*\)".*/\1/p' "$N/versao.json" 2>/dev/null | head -1)"; VER="${VER:-1.0.0}"
for c in swiftc lipo codesign hdiutil shasum sips iconutil plutil; do command -v "$c" >/dev/null || { echo "Falta '$c'. Rode: xcode-select --install"; exit 1; }; done
OUT="$MAC/saida/$(date +%Y%m%d-%H%M%S)"; APP="$OUT/Astra.app"; RES="$APP/Contents/Resources/EclipseLink"
mkdir -p "$APP/Contents/MacOS" "$RES"; echo "Saida (nova, nada anterior e apagado): $OUT"

echo "1/6 janela nativa (universal: Apple Silicon + Intel)"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT; OK=""
for a in arm64 x86_64; do swiftc -O -target "$a-apple-macos12.0" AstraJanela.swift -o "$T/j-$a" -framework Cocoa -framework WebKit 2>"$T/e-$a" && OK="$OK $T/j-$a" || echo "  aviso: nao compilou para $a ($(tail -1 "$T/e-$a"))"; done
[ -n "$OK" ] || { echo "Falha ao compilar a janela."; exit 1; }
# shellcheck disable=SC2086
lipo -create $OK -output "$APP/Contents/MacOS/AstraJanela"; echo "  arquiteturas: $(lipo -archs "$APP/Contents/MacOS/AstraJanela")"
cp Astra "$APP/Contents/MacOS/Astra"; chmod 755 "$APP/Contents/MacOS/Astra" "$APP/Contents/MacOS/AstraJanela"
cp Info.plist "$APP/Contents/Info.plist"; plutil -lint "$APP/Contents/Info.plist" >/dev/null

echo "2/6 codigo da Astra (sem dados, backups, projetos, atalhos nem lixo do Finder)"
X=(--exclude dados --exclude backup --exclude 'Astra*.exe' --exclude lancador --exclude mac --exclude projetos.json --exclude .DS_Store --exclude '._*' --exclude .git)
rsync -a --no-links "${X[@]}" "$N/" "$RES/astra-nucleo/"; rsync -a --no-links "${X[@]}" "$EL/estudio-2d/" "$RES/estudio-2d/"
for m in modelos jogos3d/modelo-godot roblox/modelo-roblox; do [ -d "$EL/$m" ] && mkdir -p "$RES/$(dirname "$m")" && rsync -a --no-links "${X[@]}" "$EL/$m" "$RES/$(dirname "$m")/" || true; done
[ -z "$(find "$APP" -type l)" ] || { echo "Ha atalhos (symlinks) dentro do app; a assinatura nao aceita atalhos para fora."; exit 1; }

echo "3/6 icone"
mkdir -p "$T/i.iconset"; sips -s format png "$N/astra.ico" --out "$T/base.png" >/dev/null
for s in 16 32 128 256 512; do sips -z $s $s "$T/base.png" --out "$T/i.iconset/icon_${s}x${s}.png" >/dev/null; sips -z $((s*2)) $((s*2)) "$T/base.png" --out "$T/i.iconset/icon_${s}x${s}@2x.png" >/dev/null; done
iconutil -c icns "$T/i.iconset" -o "$APP/Contents/Resources/astra.icns"

echo "4/6 manifesto de integridade (SHA-256 de cada arquivo, ANTES de assinar)"
( cd "$RES" && find . -type f ! -name MANIFESTO.sha256 | LC_ALL=C sort | while IFS= read -r f; do shasum -a 256 "$f"; done ) > "$APP/Contents/Resources/MANIFESTO.sha256"
echo "  $(wc -l < "$APP/Contents/Resources/MANIFESTO.sha256" | tr -d ' ') arquivos"

echo "5/6 assinatura (de dentro para fora, sem --deep) e verificacao"
codesign --force --sign "$ID" --timestamp=none -i local.astra.app.janela "$APP/Contents/MacOS/AstraJanela"
codesign --force --sign "$ID" --timestamp=none -i local.astra.app "$APP"
codesign --verify --strict --verbose=2 "$APP"
if xattr -lr "$APP" 2>/dev/null | grep -q com.apple.quarantine; then echo "ERRO: o app recem-montado ja tem quarentena; algo copiou de um download. Nao vou continuar."; exit 1; fi

echo "6/6 imagem de disco e SHA-256"
cp LEIA-ME-MAC.txt instalar-mac.sh verificar-mac.sh diagnosticar-mac.sh preparar-node-mac.sh "$OUT/"
mkdir -p "$T/dmg"; cp -R "$APP" "$T/dmg/"; cp LEIA-ME-MAC.txt instalar-mac.sh verificar-mac.sh diagnosticar-mac.sh preparar-node-mac.sh "$T/dmg/"
hdiutil create -volname "Astra $VER" -srcfolder "$T/dmg" -ov -format UDZO "$OUT/Astra-$VER.dmg" >/dev/null
( cd "$OUT" && shasum -a 256 "Astra-$VER.dmg" | tee "Astra-$VER.dmg.sha256" )
echo; echo "Pronto em $OUT"
echo "Proximo passo (voce decide): bash \"$OUT/instalar-mac.sh\"   |   conferir: bash \"$OUT/verificar-mac.sh\" \"$APP\""
