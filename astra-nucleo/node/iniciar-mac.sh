#!/bin/bash
# Abre a Astra (servidor Node) neste Mac. Não instala nada: só precisa do Node 18+ já instalado (node -v).
# A rede para iPhone/iPad fica DESLIGADA; ligue só em http://127.0.0.1:8737/rede.html quando quiser.
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "Node.js nao encontrado. Instale-o do site oficial (nodejs.org) com a sua autorizacao e rode de novo."; exit 1; }
(sleep 1; open "http://127.0.0.1:8737/") &
exec node servidor.mjs "$@"
