
## Importação da Twilight real (FLA CS5+/XFL, 376 símbolos)
- Abre, 113 partes (111 com imagem), 19 ângulos, 96 trilhas, ~1250 chaves de pose; sem erros no console.
- Render recortado na caixa do puppet (≤1500 px): importação 148 s → ~92 s em Chrome headless sem GPU (no Ally com GPU tende a ser menor).
- Scripts (DoAction/DOMFrame) nunca são executados.

## Cache, progresso, FFDec, Mac/iPad/celular (22/12/2026)
- Importação de puppets: cache em IndexedDB (chave = hash do arquivo + versão `c3`, até 6 puppets, limpar com `__astraCacheLimpar()`); a UI importa a vista principal em segundos (Twilight real: ~7–9 s vs ~100 s) e os demais ângulos em segundo plano (`o.__prontos`), com barra `#impProg`. Reimportar o mesmo arquivo: ~0,3–0,5 s. Importadores em lote (biblioteca/MLP) continuam esperando tudo, mas também usam o cache.
- FFDec (JPEXS): `../ffdec/` — instalador com autorização, verificação de SHA-256, `verificar-compat.sh` e `converter-swf.sh`. A UI usa `/api/ffdec/converter` só se o servidor Node tiver o FFDec instalado (`__estudioFFDec`).
- `../mac-web/servir.js`: servidor Node sem dependências (Mac; `--lan` para iPad/celular com token), proxy do Ollama, FFDec, puppets baixados. PWA (`manifest.webmanifest`, `sw.js`, `icone.svg`) e layout de celular (`estudio-mobile.js`).
- IA local: `N.pedirPosesIA` (frase → passos validados) usado pelo botão 🧠 e por `validar-ollama.html` (10 frases, critério ≥80% válidas e ≥60% com a pose certa; no Ally: `Validar Ollama.cmd`). Endereço: `N.ollamaBase()` (`localStorage astra.ollama`).
- Testes: `teste-fla.py` (+cache/progressivo, +validade do pacote exportado), `teste-mobile.py`.

## Episódio completo com puppet real (23/12/2026)
- `teste-episodio-mlp.py` (precisa do .fla real; `TWILIGHT_FLA=...`): importa a Twilight (113 partes em ~6 s), anima por texto, fala com áudio + sincronia labial, exporta e confere com ffprobe/ffmpeg (MP4 H.264, 640×360, ~4 s, áudio audível, quadros diferentes). Desenho: mediana ~2 ms, p95 ~5 ms por quadro sem GPU.
- Exportação MP4: prefere H.264 + AAC (`avc1.640028,mp4a.40.2`); Chrome do Linux não codifica AAC e cai para Opus (Chrome/Edge do Windows e do Mac codificam AAC). Gravação em tempo real (limite do MediaRecorder).
- Ally/Windows: `ffdec/instalar-ffdec.ps1` + `Abrir Estudio Pro.cmd` (servidor `mac-web/servir.js`, dados em `%LOCALAPPDATA%\Astra`).

## Pele por pesos de esqueleto e MP4 acelerado (2026-12-23)
- **Malha com pesos** (`malha.pesos`): `N.pesosAuto`, `N.pintarPeso`, `N.removerPesos`, `N.pele` em `estudio-pro.js`; UI na seção de malha ("Vincular ao esqueleto", pincel de pesos no palco). Teste: `node estudio-2d/teste-malha-pele.js` e bloco 4b de `teste-pro.py`.
- **MP4 acelerado** (`estudio-mp4.js`): WebCodecs H.264 + mixagem offline + AAC (ou Opus se o navegador não tiver) + gravador MP4 próprio (faststart). Mais rápido que o tempo real (3 s de 720p em ~0,4 s no teste). Shift+clique em "Exportar vídeo" ou `localStorage['estudio.mp4.tempoReal']='1'` força o modo em tempo real; se o modo acelerado falhar, cai sozinho nele. Teste: `python3 estudio-2d/teste-mp4.py`.

## Checklist de testes reais no Ally (Windows)
1. Dar duplo clique em `ffdec/Instalar FFDec e dependencias.cmd` (pede confirmação; usa winget e GitHub oficial; instala só para o usuário).
2. `Abrir Estudio Pro.cmd` abre o estúdio; em "Importar" escolha um SWF/FLA antigo e confira se o FFDec foi usado (indicador de progresso).
3. `Validar Ollama.cmd` (ou `validar-ollama.html`) com o Ollama rodando: confere /api/tags e gera poses.
4. Exportar vídeo: deve mostrar "Exportando MP4 (acelerado)"; abrir o .mp4 no Windows e conferir áudio AAC.
5. Anotar qualquer falha e mandar a mensagem exibida.

## Diagnóstico, FLA antigo e AAC (2026-12-23)
- `diagnostico.js` (botão 🩺): navegador, servidor, Java, FFDec (converte um SWF gerado por `swf-teste.js`), MP4 H.264, AAC, detector de FLA binário, Ollama (cria animação editável em projeto temporário e confere salvar/abrir), e compatibilidade real dos arquivos em `<dados>/amostras`. Correções por botão; instalação via `/api/instalar` (Windows, ou `--permitir-instalar`).
- `fla-antigo.js`: FLA CS4/anterior (Compound File) → diálogo com JSFL do Animate, extração de imagens e orientação para o SWF.
- Servidor: `/api/diag`, `/api/instalar`, `/api/ffmpeg/aac`, `/api/relatorio`, `/amostras/*`; Java achado também nas pastas padrão do Temurin.
- Teste: `python3 estudio-2d/teste-diag.py` (servidor real, Ollama simulado, FFDec simulado por jar falso, ffmpeg real).

## Conversor de FLA com IA local (2026-12-23)
- `conversor-ia.js` (botão 🧪 Conversor FLA; "Importar FLA" = regras, "Converter com IA" = regras + Ollama): identifica formato/versão/estrutura → escolhe o método (leitor próprio de FLA/XFL; SWF próprio ou SWF → **JPEXS FFDec** → FLA; FLA binário CS4 → SWF publicado ou JSFL) → organiza partes/papéis, reconstrói hierarquia e pivôs (posição visual preservada) → repara → compara com o original (silhueta+cor, prévia lado a lado) → testa articulações (giro, filhos acompanham, chaves editáveis, salvar/abrir) → salva na Biblioteca com metadados.
- A IA só entra onde as regras não resolvem (partes órfãs, diagnóstico de falha, explicação de erro). Sugestões vão para uma CÓPIA, em lista branca de ações, e só valem se aparência e articulações não piorarem.
- Proteção: o personagem convertido é retirado da cena; foto das cenas antes/depois e restauração automática; recursos temporários limpos ao fechar; original nunca alterado/executado (ActionScript ignorado).
- Teste: `python3 estudio-2d/teste-conversor-ia.py` (Twilight real: 112 partes, 70 articuladas, semelhança 99,5%, 70/70 articulações; IA simulada).

## Limitações do Astra FLA Converter (2026-12-23)
**Resolvido e testado**
- **Vetores originais**: cada peça guarda o SVG original (`desenho.vetor`) além do PNG de reserva. Botão `▱ Vetor` desenha em vetor (nítido em qualquer zoom). SVG só entra se passar em `N.svgSeguro` (sem script, eventos, `foreignObject`, `@import`, links externos); no Twilight real: 109 peças, 332 KB, IoU vetor×PNG 99,6 %. Salvar/abrir, biblioteca e cache carregam o vetor.
- **Áudio**: XFL (`DOMSoundItem` + `soundName/soundSync/soundLoop/inPoint44/outPoint44`) e SWF (`DefineSound`, `StartSound`, fluxo MP3) viram faixas de áudio da cena, com corte e repetição. Sons dentro de símbolos/clipes são contados e declarados, não posicionados.
- **FLA binário (CS4-)**: leitor real de Compound File (FAT, mini-FAT, diretório); extrai PNG/JPEG/WAV/MP3 gravados sem compressão; se houver `nome.swf` em `amostras`, oferece converter por ele.
- **Filtros/mistura/easing**: Blur, Glow, DropShadow (externos) e AdjustColor viram filtros SVG; `blendMode` multiply/screen/overlay/darken/lighten/difference/hardlight/add; `CustomEase` (Bézier por pontos). O que não é suportado entra na lista de perdas do relatório.
- **Comparação visual**: por vista (quadro‑chave do puppet) — Twilight real: 19 vistas, média 99,3 %, pior 98,5 %.
- **IA**: `validarIA()` (botão 🧠 e Diagnóstico) mede hierarquia com ids neutros (gabarito = esqueleto da Lumi), JSON válido e latência; marca servidor simulado como “sem valor”. **Falta rodar com o Qwen real no Ally.**
- Diagnóstico › amostras agora converte cada arquivo pelo conversor (semelhança, articulações, sons, perdas).

**Pendências reais**
- Linha do tempo/formas do FLA binário: formato proprietário não documentado (sem amostra CS4 real para engenharia reversa).
- Só o Twilight real estava disponível; outras puppets: coloque em `amostras` e rode o Diagnóstico.
- Efeitos de filtro interno/Bevel/Gradient, `blendMode` subtract/invert/alpha/erase; tween de cor (tint/brilho) e Motion Tween CC (`AnimationCore`) sem amostra real; clipes de filme ficam no quadro 0.
- Testes de áudio/CFB/filtros usam arquivos sintéticos (provam o leitor, não a compatibilidade com arquivos do Animate).
