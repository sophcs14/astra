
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
