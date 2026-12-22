#!/usr/bin/env bash
# Converte um SWF (inclusive Flash antigo) em FLA/XFL com o FFDec. Uso: converter-swf.sh arquivo.swf [fla|xfl] [cs6|cs5|cs4|cs3|f8|mx2004|mx|f5|cc]
# O FFDec só LÊ o SWF e escreve arquivos: nenhum script do arquivo é executado. Saída ao lado do arquivo.
set -euo pipefail
DADOS="${ASTRA_DADOS:-$HOME/Downloads/astra-mac}"; J="$(ls -d "$DADOS"/ferramentas/ffdec_*/ffdec.jar 2>/dev/null | sort | tail -1 || true)"
[ -n "$J" ] || { echo "FFDec não instalado. Rode ffdec/instalar-ffdec.sh (pede autorização)."; exit 2; }
IN="${1:?uso: converter-swf.sh arquivo.swf [fla|xfl] [versao]}"; FMT="${2:-fla}"; VER="${3:-cs6}"
case "$FMT" in fla|xfl) ;; *) echo "formato deve ser fla ou xfl"; exit 2;; esac
head -c3 "$IN" | grep -qE '^(FWS|CWS|ZWS)$' || { echo "Isto não é um SWF (FFDec não lê .fla binário antigo; use o .swf publicado dele)."; exit 3; }
OUT="$(dirname "$IN")/$(basename "${IN%.*}")-ffdec"; rm -rf "$OUT"
java -Djava.awt.headless=true -jar "$J" -cli -format "$FMT:$VER" -export "$FMT" "$OUT" "$IN"
echo "Convertido em: $OUT"; ls -1 "$OUT" | head
