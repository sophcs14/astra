#!/bin/bash
# Verificacao SOMENTE LEITURA do Astra.app: assinatura, arquiteturas, manifesto SHA-256 e (se existir) o SHA-256 do .dmg. Nao altera nada.
# Uso: bash verificar-mac.sh [caminho/Astra.app] [Astra-1.0.0.dmg]
APP="${1:-/Applications/Astra.app}"; DMG="${2:-}"; ok=0
[ -d "$APP" ] || { echo "Nao achei $APP"; exit 2; }
if codesign --verify --strict --verbose=1 "$APP" 2>/tmp/astra-cs.$$; then echo "OK  assinatura valida e selo do pacote integro"; else echo "FALHA assinatura: $(tail -1 /tmp/astra-cs.$$)"; ok=1; fi; rm -f /tmp/astra-cs.$$
echo "    arquiteturas da janela: $(lipo -archs "$APP/Contents/MacOS/AstraJanela" 2>/dev/null || echo '?')  | este Mac: $(uname -m)"
M="$APP/Contents/Resources/MANIFESTO.sha256"
if [ -f "$M" ]; then if ( cd "$APP/Contents/Resources/EclipseLink" && shasum -a 256 -c "$M" >/dev/null 2>&1 ); then echo "OK  manifesto: todos os arquivos conferem"; else echo "FALHA manifesto: algum arquivo mudou ou faltou"; ok=1; fi; else echo "AVISO sem manifesto (app montado por versao antiga)"; fi
if [ -n "$DMG" ] && [ -f "$DMG.sha256" ]; then if ( cd "$(dirname "$DMG")" && shasum -a 256 -c "$(basename "$DMG").sha256" >/dev/null 2>&1 ); then echo "OK  SHA-256 do .dmg confere"; else echo "FALHA SHA-256 do .dmg: baixe/copie de novo"; ok=1; fi; fi
if xattr -p com.apple.quarantine "$APP" >/dev/null 2>&1; then echo "INFO marcado pelo macOS como vindo da internet (quarentena). Isso e normal e NAO foi alterado."; fi
exit $ok
