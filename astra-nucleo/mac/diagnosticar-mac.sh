#!/bin/bash
# Diagnostico SOMENTE LEITURA da causa do aviso "Astra esta danificado / nao pode ser aberto". Nao altera, nao assina, nao remove nada.
# Uso: bash diagnosticar-mac.sh [caminho/Astra.app]
APP="${1:-/Applications/Astra.app}"; HERE="$(cd "$(dirname "$0")" && pwd)"
echo "== Sistema: $(sw_vers -productVersion 2>/dev/null) $(uname -m)"
[ -d "$APP" ] || { echo "Nao achei $APP"; exit 2; }; echo "== App: $APP"
plutil -lint "$APP/Contents/Info.plist" >/dev/null 2>&1 && P=1 || P=0; echo "Info.plist valido: $([ $P = 1 ] && echo sim || echo NAO)"
EXE="$("${PLISTBUDDY:-/usr/libexec/PlistBuddy}" -c 'Print :CFBundleExecutable' "$APP/Contents/Info.plist" 2>/dev/null)"; E=0; [ -x "$APP/Contents/MacOS/$EXE" ] && E=1; echo "Executavel principal ($EXE) existe e e executavel: $([ $E = 1 ] && echo sim || echo NAO)"
ARCH="$(lipo -archs "$APP/Contents/MacOS/AstraJanela" 2>/dev/null)"; echo "Arquiteturas da janela: ${ARCH:-?} (este Mac: $(uname -m))"
case " $ARCH " in *" $(uname -m) "*) A=1;; *) A=0;; esac
Q="$(xattr -p com.apple.quarantine "$APP" 2>/dev/null)"; echo "Quarentena (so leitura): ${Q:-ausente}"
CS="$(codesign --verify --deep --strict --verbose=2 "$APP" 2>&1)"; S=$?; echo "Assinatura: $([ $S = 0 ] && echo valida || echo "PROBLEMA -> $(echo "$CS" | tail -2 | tr '\n' ' ')")"
codesign -dvv "$APP" 2>&1 | grep -E 'Identifier|Signature|Authority|TeamIdentifier|Sealed' | sed 's/^/    /'
SP="$(spctl --assess --type execute --verbose=2 "$APP" 2>&1)"; echo "Gatekeeper (so avalia): $(echo "$SP" | tr '\n' ' ')"
M="$APP/Contents/Resources/MANIFESTO.sha256"; MF=-1; if [ -f "$M" ]; then ( cd "$APP/Contents/Resources/EclipseLink" && shasum -a 256 -c "$M" >/dev/null 2>&1 ) && MF=1 || MF=0; fi; echo "Manifesto SHA-256: $([ $MF = 1 ] && echo confere || { [ $MF = 0 ] && echo DIFERENTE || echo 'nao existe'; })"
echo; echo "== CAUSA MAIS PROVAVEL"
if [ $P = 0 ] || [ $E = 0 ]; then echo "Pacote malformado (Info.plist ou executavel). Refaca a montagem com montar-mac.sh neste Mac."
elif [ $MF = 0 ]; then echo "Arquivos alterados ou corrompidos depois da montagem (copia/download incompleto). Copie de novo e compare o SHA-256 do .dmg (.sha256 ao lado)."
elif [ $A = 0 ]; then echo "Arquitetura incompativel: o app nao tem codigo para $(uname -m). Monte neste Mac (montar-mac.sh gera universal)."
elif [ $S != 0 ]; then echo "ASSINATURA AUSENTE OU QUEBRADA (causa tipica de 'danificado' em Mac Apple Silicon): algo mudou o app depois de assinado, ou a copia perdeu atributos. Nao e perigo: reinstale com instalar-mac.sh (reassina LOCALMENTE com a ferramenta da Apple, com a sua confirmacao) ou monte neste Mac."
elif [ -n "$Q" ] && echo "$SP" | grep -qi 'rejected'; then echo "Assinatura e arquivos OK. O aviso vem de o app nao ser notarizado pela Apple (so a conta paga resolve) e ter vindo de download/AirDrop. Opcoes legitimas: (1) montar neste Mac, sem download; (2) Ajustes do Sistema > Privacidade e Seguranca > 'Abrir Mesmo Assim' (decisao sua, por app)."
else echo "Nenhum problema encontrado por estas verificacoes. Se ainda avisar, rode: log show --last 3m --predicate 'process == \"syspolicyd\" || process == \"amfid\"' e envie o texto."; fi
