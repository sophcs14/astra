#!/usr/bin/env bash
# Instala o JPEXS Free Flash Decompiler (FFDec) SÓ com a sua autorização, em ~/Downloads/astra-mac/ferramentas.
# Fonte oficial: https://github.com/jindrapetrik/jpexs-decompiler/releases  (código aberto, GPL-3.0)
# Nada é instalado no sistema do Mac, nenhuma configuração é alterada. Para desinstalar: apague a pasta ferramentas/ffdec_*.
set -euo pipefail
DADOS="${ASTRA_DADOS:-$HOME/Downloads/astra-mac}"; FERR="$DADOS/ferramentas"
API="https://api.github.com/repos/jindrapetrik/jpexs-decompiler/releases/latest"
SIM=0;SO_FFMPEG=0;for a in "$@";do [ "$a" = "--sim" ]&&SIM=1;[ "$a" = "--so-ffmpeg" ]&&SO_FFMPEG=1;done
pergunta(){ [ "$SIM" = 1 ]&&return 0; local r; read -r -p "$1 [s/N] " r </dev/tty || r=n; [[ "$r" =~ ^([sS]|[sS][iI][mM]|[yY])$ ]]; }
[ "$SIM" = 1 ] || [ -t 0 ] || [ -r /dev/tty ] || { echo "Rode este script num Terminal (ele precisa da sua resposta)."; exit 2; }
[ "$SO_FFMPEG" = 1 ]&&{ echo "No Mac/Linux o ffmpeg vem do gerenciador do sistema (ex.: brew install ffmpeg), com a autorização do dono do aparelho. Nada foi instalado."; exit 9; }
echo "== FFDec para a Astra =="
echo "Pasta exclusiva: $DADOS  (nada fora dela será modificado)"
# 1) Java
if command -v java >/dev/null 2>&1 && java -version >/dev/null 2>&1; then
  echo "Java encontrado: $(java -version 2>&1 | head -1)  (reaproveitado, nada a instalar)"
else
  echo "Java NÃO encontrado. O FFDec precisa de Java (JRE/JDK)."
  echo "Fontes oficiais: Eclipse Temurin em https://adoptium.net  ou  'brew install --cask temurin' (Homebrew)."
  if command -v brew >/dev/null 2>&1 && pergunta "Autoriza rodar 'brew install --cask temurin' agora? (instala o Java no Mac)"; then brew install --cask temurin
  else echo "Sem Java não dá para continuar. Instale pela fonte oficial acima e rode este script de novo."; exit 3; fi
fi
command -v curl >/dev/null || { echo "curl não encontrado."; exit 4; }; command -v unzip >/dev/null || { echo "unzip não encontrado."; exit 4; }
# 2) versão mais recente estável (a API oficial só devolve releases estáveis em /latest)
echo "Consultando a última versão estável em github.com/jindrapetrik/jpexs-decompiler ..."
meta="$(curl -fsSL --proto '=https' --tlsv1.2 "$API")"
url="$(printf '%s' "$meta" | python3 -c 'import sys,json,re;j=json.load(sys.stdin);a=[x for x in j["assets"] if re.fullmatch(r"ffdec_[0-9.]+\.zip",x["name"])];print(a[0]["browser_download_url"] if a else "")')"
dig="$(printf '%s' "$meta" | python3 -c 'import sys,json,re;j=json.load(sys.stdin);a=[x for x in j["assets"] if re.fullmatch(r"ffdec_[0-9.]+\.zip",x["name"])];print((a[0].get("digest") or "") if a else "")')"
[ -n "$url" ] || { echo "Não achei o ffdec_*.zip na última versão. Baixe manualmente da página oficial."; exit 5; }
nome="$(basename "$url" .zip)"; alvo="$FERR/$nome"
echo "Versão: $nome"; echo "Arquivo: $url"; echo "Destino: $alvo"
pergunta "Autoriza baixar e extrair o FFDec nessa pasta?" || { echo "Cancelado. Nada foi baixado."; exit 0; }
mkdir -p "$FERR" "$DADOS/tmp"; chmod 700 "$DADOS" 2>/dev/null || true
tmp="$(mktemp -d "$DADOS/tmp/ffdec-XXXXXX")"; trap 'rm -rf "$tmp"' EXIT
curl -fL --proto '=https' --tlsv1.2 -o "$tmp/ffdec.zip" "$url"
calc="$(shasum -a 256 "$tmp/ffdec.zip" | cut -d' ' -f1)"
if [[ "$dig" == sha256:* ]]; then
  [ "${dig#sha256:}" = "$calc" ] || { echo "SHA-256 NÃO confere com o publicado pelo GitHub. Arquivo descartado."; exit 6; }
  echo "SHA-256 confere com o publicado pelo GitHub: $calc"
else
  echo "O GitHub não publicou o SHA-256 desta versão. O arquivo baixado tem: $calc"
  pergunta "Você conferiu esse valor com a página oficial e quer continuar?" || { echo "Descartado."; exit 6; }
fi
mkdir -p "$alvo"; unzip -q -o "$tmp/ffdec.zip" -d "$alvo"
[ -f "$alvo/ffdec.jar" ] || { echo "ffdec.jar não está no pacote; removendo."; rm -rf "$alvo"; exit 7; }
# 3) teste real: o FFDec precisa abrir e responder
if java -Djava.awt.headless=true -jar "$alvo/ffdec.jar" -help >/dev/null 2>&1; then echo "OK: FFDec responde neste Java."; else echo "AVISO: o FFDec não respondeu com este Java; atualize o Java (Temurin LTS recente) e rode 'verificar-compat.sh'."; fi
echo "Pronto. Próximo passo: bash ffdec/verificar-compat.sh   (mede a compatibilidade REAL com SWF antigos)"
