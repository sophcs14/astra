#!/bin/bash
# Instala o Eclipse 0.11.0 em Aplicativos. Nao usa senha de administrador, nao apaga versoes antigas
# e NAO remove a quarentena nem desliga o Gatekeeper: o macOS continua conferindo o app.
set -e
cd "$(dirname "$0")"
APP="Eclipse 0.11.0.app"
[ -d "$APP" ] || { echo "Nao encontrei $APP nesta pasta. Extraia o ZIP inteiro."; exit 1; }
if [ "$(uname -m)" != "arm64" ]; then
  echo "Este Eclipse e so para Mac com Apple Silicon (M1 ou mais novo). Este Mac e $(uname -m)."; exit 1
fi
DEST="/Applications"
[ -w "$DEST" ] || { DEST="$HOME/Applications"; mkdir -p "$DEST"; }
if pgrep -f "Eclipse.*\.app/Contents/MacOS/Eclipse" >/dev/null; then
  echo "Feche o Eclipse que esta aberto e rode de novo."; exit 1
fi
rm -rf "$DEST/$APP"            # so a copia desta mesma versao
cp -R "$APP" "$DEST/"
chmod +x "$DEST/$APP/Contents/MacOS/Eclipse"
# Assinatura local (ad-hoc) feita pela ferramenta da Apple neste Mac. Sem ela o macOS diz "danificado".
codesign --force --sign - "$DEST/$APP"
codesign --verify --strict --verbose=1 "$DEST/$APP"
defaults write local.eclipse.astra.mac NSAppSleepDisabled -bool YES
echo "Pronto: $DEST/$APP"
echo "Na primeira abertura o macOS pode dizer que nao consegue verificar o desenvolvedor."
echo "Se isso acontecer: Ajustes do Sistema > Privacidade e Seguranca > 'Abrir Mesmo Assim' (decisao sua)."
open "$DEST/$APP"