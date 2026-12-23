#!/bin/bash
# Instala o Astra.app SEM senha de administrador e SEM apagar nada: se ja existir um Astra.app, ele e RENOMEADO (reserva).
# NAO remove a quarentena, NAO desliga o Gatekeeper e NAO usa spctl/xattr para contornar o macOS.
# Se a assinatura da copia instalada estiver quebrada, oferece reassinar LOCALMENTE (ad hoc, ferramenta da Apple), so com o seu "s".
# Uso: bash instalar-mac.sh [caminho/Astra.app]   (padrao: o Astra.app ao lado deste script)
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"; SRC="${1:-$AQUI/Astra.app}"; NOME="Astra.app"
[ -d "$SRC" ] || { echo "Nao encontrei $SRC. Passe o caminho do Astra.app."; exit 1; }
echo "== 1/4 Verificando o pacote (somente leitura)"; bash "$AQUI/verificar-mac.sh" "$SRC" || echo "   (falhas acima serao tratadas ou voce pode parar agora)"
DEST="${ASTRA_DESTINO:-/Applications}"; [ -w "$DEST" ] || { DEST="$HOME/Applications"; mkdir -p "$DEST"; }
echo; echo "Vou copiar para: $DEST/$NOME"; [ -e "$DEST/$NOME" ] && echo "O $NOME que ja existe la sera RENOMEADO para $NOME.anterior-<data> (nada e apagado)."
pgrep -f "$NOME/Contents/MacOS" >/dev/null && { echo "Feche a Astra e rode de novo."; exit 1; }
# ASTRA_SIM=1: o botao "Atualizar Astra" ja pediu a SUA autorizacao na interface; so as perguntas "continuar" e "abrir" sao puladas (a de reassinar continua interativa).
if [ "${ASTRA_SIM:-}" = 1 ]; then r=s; else read -r -p "Continuar? [s/N] " r; fi; [ "$r" = s ] || [ "$r" = S ] || { echo "Cancelado. Nada foi alterado."; exit 0; }
echo "== 2/4 Copiando"; [ -e "$DEST/$NOME" ] && mv "$DEST/$NOME" "$DEST/$NOME.anterior-$(date +%Y%m%d-%H%M%S)"
ditto "$SRC" "$DEST/$NOME"
echo "== 3/4 Conferindo a copia"
if ! bash "$AQUI/verificar-mac.sh" "$DEST/$NOME"; then
  echo; echo "A assinatura ou os arquivos da copia nao conferem (o que causa 'danificado')."
  if codesign --verify --strict "$DEST/$NOME" >/dev/null 2>&1; then echo "A assinatura esta valida; entao o problema e no manifesto (arquivo alterado). Nao vou reassinar: copie o app de novo."; exit 1; fi
  read -r -p "Reassinar esta copia localmente (ad hoc) com o codesign da Apple, sem tocar na quarentena? [s/N] " r
  if [ "$r" = s ] || [ "$r" = S ]; then codesign --force --sign - --timestamp=none -i local.astra.app.janela "$DEST/$NOME/Contents/MacOS/AstraJanela"; codesign --force --sign - --timestamp=none -i local.astra.app "$DEST/$NOME"; bash "$AQUI/verificar-mac.sh" "$DEST/$NOME" || exit 1; else echo "Nao reassinado. Copia deixada em $DEST/$NOME."; exit 1; fi
fi
echo "== 4/4 Pronto: $DEST/$NOME"
echo "Se o macOS avisar que nao pode verificar o desenvolvedor: Ajustes do Sistema > Privacidade e Seguranca > 'Abrir Mesmo Assim' (decisao sua)."
echo "Se avisar 'danificado': bash \"$AQUI/diagnosticar-mac.sh\" \"$DEST/$NOME\"  (so le, e diz a causa)."
if [ "${ASTRA_SIM:-}" = 1 ]; then r=n; else read -r -p "Abrir a Astra agora? [s/N] " r; fi; if [ "$r" = s ] || [ "$r" = S ]; then open "$DEST/$NOME"; fi
