#!/usr/bin/env bash
# Mede a compatibilidade REAL do FFDec instalado: gera SWFs de teste nas versões 4 a 10 (formas, sprite, gradiente, bitmap, movimento),
# converte cada um em FLA (cs6) e confere se saiu um pacote com DOMDocument.xml. Também testa os arquivos que você passar como argumento.
# Uso: verificar-compat.sh [arquivo.swf ...]      Não executa nada de dentro dos SWFs.
set -uo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"; DADOS="${ASTRA_DADOS:-$HOME/Downloads/astra-mac}"; T="$DADOS/tmp/compat-$$"; mkdir -p "$T"; trap 'rm -rf "$T"' EXIT
J="$(ls -d "$DADOS"/ferramentas/ffdec_*/ffdec.jar 2>/dev/null | sort | tail -1 || true)"; [ -n "$J" ] || { echo "FFDec não instalado (ffdec/instalar-ffdec.sh)."; exit 2; }
echo "FFDec: $J"; java -version 2>&1 | head -1
python3 - "$AQUI/../estudio-2d" "$T" <<'PY'
import sys;sys.path.insert(0,sys.argv[1]);from swf_fix import swf
for v in (4,5,6,7,8,9,10):
    b=bytearray(swf('raw',True));b[3]=v;open(f"{sys.argv[2]}/teste_v{v}.swf",'wb').write(b)
b=bytearray(swf('zlib',True));open(f"{sys.argv[2]}/teste_zlib.swf",'wb').write(b)
b=bytearray(swf('lzma',True));open(f"{sys.argv[2]}/teste_lzma.swf",'wb').write(b)
PY
for a in "$@"; do cp "$a" "$T/usuario_$(basename "$a")"; done
printf '%-28s %-10s %-8s %s\n' ARQUIVO "SWF ver" RESULTADO DETALHE; ok=0; tot=0
for f in "$T"/*.swf; do n="$(basename "$f")"; tot=$((tot+1)); ver="$(head -c4 "$f" | tail -c1 | od -An -tu1 | tr -d ' ')"
  o="$T/out_$n"; if java -Djava.awt.headless=true -jar "$J" -cli -format fla:cs6 -export fla "$o" "$f" >"$o.log" 2>&1; then
    a="$(ls "$o"/*.fla 2>/dev/null | head -1)"; if [ -n "$a" ] && unzip -l "$a" 2>/dev/null | grep -q DOMDocument.xml; then ok=$((ok+1)); printf '%-28s %-10s %-8s %s\n' "$n" "$ver" OK "$(du -k "$a" | cut -f1) KB"; else printf '%-28s %-10s %-8s %s\n' "$n" "$ver" FALHOU "sem DOMDocument.xml"; fi
  else printf '%-28s %-10s %-8s %s\n' "$n" "$ver" FALHOU "$(tail -1 "$o.log")"; fi; done
echo "Resultado: $ok de $tot convertidos. Arraste um .fla gerado para a aba 2D da Astra para conferir o desenho/animação."
[ "$ok" -eq "$tot" ]
