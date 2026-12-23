#!/bin/bash
# Prepara o Node.js SO PARA A ASTRA (sem senha de administrador, sem mexer no resto do Mac).
# Baixa do site oficial nodejs.org, confere o SHA-256 publicado por eles e extrai em ~/Library/Application Support/Astra/node.
# Rode so quando voce autorizar a instalacao. Para remover: apague essa pasta "node".
set -e
D="$HOME/Library/Application Support/Astra"; mkdir -p "$D"
case "$(uname -m)" in arm64) P=darwin-arm64;; x86_64) P=darwin-x64;; *) echo "Processador nao reconhecido"; exit 1;; esac
B="https://nodejs.org/dist/latest-v22.x"; T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
echo "Consultando $B ..."
curl -fsSL "$B/SHASUMS256.txt" -o "$T/SHA.txt"
L="$(grep "node-v[0-9.]*-$P.tar.gz\$" "$T/SHA.txt")"; [ -n "$L" ] || { echo "Nao achei o pacote $P na lista oficial."; exit 1; }
H="${L%% *}"; N="${L##* }"
echo "Baixando $N ..."; curl -fL --progress-bar "$B/$N" -o "$T/$N"
echo "$H  $T/$N" | shasum -a 256 -c - >/dev/null || { echo "SHA-256 NAO confere: nada foi instalado."; exit 1; }
rm -rf "$D/node.novo"; mkdir -p "$D/node.novo"; tar -xzf "$T/$N" -C "$D/node.novo" --strip-components=1
"$D/node.novo/bin/node" -v >/dev/null; rm -rf "$D/node"; mv "$D/node.novo" "$D/node"
echo "Pronto: Node $("$D/node/bin/node" -v) em $D/node (so a Astra usa)."
