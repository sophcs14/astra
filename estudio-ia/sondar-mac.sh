#!/bin/bash
# Sonda do Mac para o Estúdio de IA. SÓ LÊ: não instala, não baixa, não usa a rede, não pede senha (sem sudo).
# Como usar no Mac: abra o Terminal nesta pasta e rode:  bash sondar-mac.sh
# Gera relatorio-mac.txt aqui. Leia antes de enviar a alguém.
set -u
saida="$(cd "$(dirname "$0")" && pwd)/relatorio-mac.txt"
{
echo "Relatório do Mac para o Estúdio de IA — $(date '+%Y-%m-%d %H:%M')"
echo
echo "== Sistema =="
sw_vers 2>/dev/null
echo "Chip: $(sysctl -n machdep.cpu.brand_string 2>/dev/null)"
echo "Núcleos: $(sysctl -n hw.perflevel0.physicalcpu 2>/dev/null) de desempenho + $(sysctl -n hw.perflevel1.physicalcpu 2>/dev/null) de eficiência"
mem=$(sysctl -n hw.memsize 2>/dev/null); echo "Memória unificada: $((mem/1073741824)) GB"
system_profiler SPDisplaysDataType 2>/dev/null | grep -E "Chipset Model|Total Number of Cores|Metal" | sed 's/^ *//'
echo
echo "== Memória agora =="
memory_pressure 2>/dev/null | tail -n 1
vm_stat 2>/dev/null | awk '/page size/{p=$8} /Pages free/{f=$3} /Pages inactive/{i=$3} END{gsub("\\.","",f);gsub("\\.","",i); if(p) printf "Livre + inativa: %.1f GB\n",(f+i)*p/1073741824}'
echo "Swap: $(sysctl -n vm.swapusage 2>/dev/null)"
echo
echo "== Disco (pasta pessoal) =="
df -h "$HOME" 2>/dev/null | tail -n 1 | awk '{print "Livre: "$4" de "$2}'
echo
echo "== Temperatura e energia =="
pmset -g therm 2>/dev/null | sed 's/^/  /'
pmset -g batt 2>/dev/null | head -n 2 | sed 's/^/  /'
echo
echo "== Ferramentas já instaladas (só verifica se existem) =="
for app in "Draw Things" "DiffusionBee" "Blender" "Godot" "Ollama" "LM Studio"; do
  if [ -d "/Applications/$app.app" ] || [ -d "$HOME/Applications/$app.app" ]; then echo "  $app: instalado"; else echo "  $app: não encontrado"; fi
done
for c in python3 brew git ollama ffmpeg; do
  if command -v "$c" >/dev/null 2>&1; then v=$("$c" --version 2>/dev/null | head -n 1); echo "  $c: ${v:-sim}"; else echo "  $c: não encontrado"; fi
done
[ -d "$HOME/ComfyUI" ] && echo "  ComfyUI: pasta encontrada em ~/ComfyUI" || echo "  ComfyUI: não encontrado em ~/ComfyUI"
echo
echo "== Navegadores (para o Estúdio 2D) =="
for app in "Safari" "Google Chrome" "Firefox"; do [ -d "/Applications/$app.app" ] && echo "  $app: instalado"; done
} > "$saida" 2>&1
echo "Pronto: $saida"
