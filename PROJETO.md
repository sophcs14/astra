# Astra — guia do projeto para outra IA

Leia isto antes de mexer em qualquer coisa. Resume o que existe, onde fica, como testar e as regras do dono do projeto.
Atualizado em 22/12/2026.

## O que é

A **Astra** é uma assistente local para criar e manter projetos criativos no Windows (notebook ROG Ally), com um MacBook como segundo aparelho no futuro.
Tudo roda **neste computador**: a IA é local (Ollama), não há nuvem nem conta. A pessoa usa a Astra para:

- manter um **mod de Minecraft** (SWEM Genetics, Forge 1.20.1, Java 17) e criar mods novos;
- criar **jogos 3D** (Godot 4.8 + Blender) e **jogos Roblox** (Luau + Rojo);
- fazer **animações 2D** com puppets (estilo Flash/Animate), com magia, levitação e teletransporte, no estilo de animações de fãs de pôneis;
- deixar a Astra **observar e testar os apps sozinha** (controle de tela), com autorização e parada de emergência;
- **melhorar a própria Astra** numa cópia, com testes antes de aplicar.

O usuário escreve em português do Brasil e quer relatórios curtos.

## Regras do dono (obrigatórias)

- Nunca desativar antivírus, firewall ou outras proteções do Windows; nunca adicionar exclusões.
- Pedir autorização antes de instalar dependências ou baixar arquivos/modelos (dizer nome, origem e tamanho).
- Não acessar câmera, microfone, arquivos pessoais ou tela sem autorização. O controle de tela só vale para os apps autorizados (Godot, Minecraft, Roblox Studio) e expira sozinho.
- Sempre permitir parar na hora (parada de emergência).
- Registrar ações, instalações e conexões externas (`astra-nucleo\dados\registro.txt`).
- Preservar originais e backups. Trabalhar em **cópias** e só aplicar ao original depois de revisar e testar.
- Não executar de novo componentes suspensos (ex.: o **Astral**) sem revisão e autorização.
- Não rodar IA local junto com o Minecraft/Java aberto (memória).
- Modo econômico: ler só o necessário, relatórios curtos, mas sem cortar testes nem segurança.
- Personagens de MLP pertencem à Hasbro: não desenhar nem buscar na internet. Os dois puppets de fãs em `puppets-baixados` foram baixados a pedido do usuário e ficam só no aparelho (estão no `.gitignore`).

## Pastas principais (`EclipseLink-src`)

| Pasta | O que é |
|---|---|
| `astra-nucleo` | A Astra: servidor local (PowerShell), app web (`app.html`/`app.js`), núcleo de IA (`nucleo.js`, `forja.js`, `executor.js`), `Astra.exe` (janela WebView2) |
| `astra-nucleo\controle` | Controle autônomo de tela (`controle.ps1`, `Nativo.cs`, `corretor-ia.ps1`) |
| `astra-nucleo\dados` | Dados locais: cópias de trabalho (`areas`), histórico, lixeira, registro. **Fora do git** |
| `estudio-2d` | Animation Studio 2D (HTML/JS puro, sem dependências) |
| `jogos3d`, `roblox` | Modelos e scripts para jogos Godot e Roblox (`rodar.ps1` com ações fixas) |
| `modelos\modelo-mod-forge` | Modelo de mod Forge 1.20.1 usado para criar mods novos |
| `projetos` | Projetos criados pela Astra (jogos, animações, mods) |
| `puppets-baixados` | Puppets `.fla` de fãs, uma pasta por personagem. **Fora do git** |
| `ferramentas` | Godot, Blender, Ollama e modelos portáteis. **Fora do git** |
| `backup` | Backups feitos antes de cada mudança grande. **Fora do git** |
| `eclipse`, `astral` | Versões antigas. O Astral está **suspenso** |

Fora daqui: `C:\Users\rgsar\Downloads\SWEMGenetics` (o mod, repositório próprio `sophcs14/SWEMGenetics`).

## Como abrir e testar

- Abrir a Astra: `astra-nucleo\Astra.exe` (ou `Abrir Astra.cmd`). Servidor em `http://localhost:8737/`; fechar a janela encerra servidor e IA.
- Servidor de teste isolado (não mexe na lista real de projetos):
  `powershell -NoProfile -ExecutionPolicy Bypass -File astra-nucleo\servidor.ps1 -Porta 8760 -Projetos <copia de projetos.json> -Dados <pasta vazia>`
  Toda rota `/api/*` exige o cabeçalho `X-Astra` com a chave que o servidor põe em `<meta name="chave">` do `app.html`.
- IA local: `astra-nucleo\ligar-modelo.ps1` (Ollama em 127.0.0.1:11434). Modelos: `gemma3:4b` (visão, conversa) e `qwen2.5-coder:7b` (corrigir código).
- Testes:
  - Estúdio 2D: `/estudio-2d/testes.html` → deve mostrar `TODOS PASSARAM de 51`.
  - Núcleo da Astra: `/testes.html` (precisa do projeto de brinquedo `brinq`, que não existe mais; a bateria completa não termina sem ele).
  - Mod: compila com Gradle offline (`gradlew.bat --offline compileJava`) usando o JDK 17 de `SWEMGenetics\tools`.
  - Controle: `controle.ps1 ciclo -Projeto <cópia em dados\areas\teste-controle\...> -Corretor ia`.

## Astra (app)

Abas: Início, Conversar, Arquivos, Minecraft Studio, Game Studio 3D, Alterações, Animation Studio 2D, Image/Video Studio (dependem do MacBook), Central (abas antigas), Configurações.

- **Projetos (Início)**: criar jogo Godot, jogo Roblox, **mod Forge** e **animação 2D**; **importar** pasta existente (não copia nem muda a original); **renomear**, **duplicar**, **excluir** (pede o nome exato; vai para `dados\lixeira`, recuperável; pastas fora de `projetos\` só saem da lista). Toda mudança na lista guarda antes uma cópia de `projetos.json`.
- **Cópia de trabalho**: a IA só muda `dados\areas\<projeto>`. **Alterações › Revisar e aplicar** leva ao original com backup e desfazer. Tipos de arquivo que a IA pode escrever são limitados (`$ESCREVE` em `servidor.ps1`).
- **Melhorar a Astra**: projeto `astra` com cópia do código da interface e do núcleo. Na cópia a IA pode mudar só `.js/.html/.css/.md/.json` (nunca `.ps1/.cs/.cmd`). **🧪 Testes da cópia** confere se núcleo e interface da cópia carregam (servidos em `/astra-copia/`) e roda `testes.js`.
- **Conversar › 📎 Imagem**: imagem reduzida a 1024 px e enviada só ao modelo local de visão.
- **Busca de imagens**: rotas `puppets/buscar|info|baixar` só em Openverse e OpenGameArt, só licenças livres (CC0, CC BY, CC BY-SA, OGA-BY), com crédito. Google não é usado (exige chave paga e proíbe busca automática).

## Animation Studio 2D (`estudio-2d`)

Ordem de carga em `index.html`: `nucleo2d.js` → `magia2d.js` → `animacao-pro.js` → `fla2d.js` → `estudio.js` → `magia-ui.js` → `animacao-pro-ui.js` → `estudio-layout.js` → `biblioteca2d.js`.
API global: `window.Estudio2D` (N) e `window.__estudio` (estado do editor: `P`, `cena()`, `obj()`, `sel`, `f`, `guardar`, `desenhar`, `desenharCena`).

- **Modelo**: objetos com `base`, `trilhas` (chaves `{f,v,e}` com easing `linear|suave|entrada|saida|degrau`) e, nos bonecos, `partes` (`id, pai, x, y, rot, comp, z, desenho`). Imagens das partes ficam em `P.recursos`.
- **Puppets**: bonecos por código, imagem→puppet, SVG em camadas, **.fla (XFL, CS5+)** lido sem Adobe (`fla2d.js`). Partes com `desenho.troca` (`grupo: boca|olho|expr|asa`) são variantes.
- **Magia** (`animacao-pro.js`): estilo "cartoon" (bolha de luz com borda ondulada no chifre e no objeto levitado, como no desenho), feixe, orbe, onda, explosão, escudo, portal, teletransporte, brilho, partículas; cor, força, duração e trajetória editáveis por chave. Ponta e base do chifre são medidas nos pixels da imagem (funciona com chifre inclinado).
- **Vida automática**: respiração, piscar, crina/cauda/asas com atraso. **Roteiro** em texto (`0s Lumi entra 430 por 2.5s`, `5s Lumi levita Cristal 150 por 3s` …) vira chaves; a IA local pode escrever o roteiro.
- **Interface** (`estudio-layout.js`): palco centralizado com zoom (Ctrl+roda) e movimento (botão do meio ou Espaço+arrastar), painéis com rolagem própria, linha do tempo redimensionável, trocas escolhidas por chave (`bocaN`, `olhoN`, `exprN`), edição de cada parte (articulação, giro, comprimento, camada, esconder).
- **Biblioteca** (`biblioteca2d.js`, botão 🗂): IndexedDB `astra-biblioteca2d`; pastas por personagem; categorias (puppets, bocas, olhos, expressões, cabeças, crinas, caudas, patas, asas, acessórios, fundos, objetos); ângulos (frente, perfil, costas, três quartos) trocados por chave (`anguloN`); arrastar para o palco; trocar parte mantendo pivô/pai/giro/camada; máscara de camada; lixeira; exportar/importar `.json`; "Puppets baixados" lê `puppets-baixados` pela rota `/estudio-2d/puppets-baixados/`.
- **Aba MLP** (`mlp-ui.js`, 22/12): aba fixa 🦄 MLP no painel lateral (e botão no cabeçalho), **uma aba por personagem** (pastas da biblioteca; os puppets de `puppets-baixados` entram sozinhos dentro da Astra) + 🏞 Cenários + 📦 Importar/Exportar. Clicar ou arrastar um puppet o põe no palco já selecionado; abaixo ficam as abas do puppet: Bocas, Olhos, Expressões (desenhos do próprio puppet com chave no quadro + os da biblioteca), Poses, Corpo, Acessórios, Ângulos e Atalhos (movimento, magia, teletransporte, voo via `N.roteiro`/`N.executar`). Pesquisa, miniaturas, painel ajustável (arraste a borda), toque (alça ✥). Exporta/importa personagem ou item em `.json`. Usa a mesma biblioteca da 🗂 e não muda o formato de projetos. `__estudio.sel` agora aceita atribuição. Teste: `python estudio-2d/teste-mlp.py` (Playwright + Chrome).
- **Flash/Animate (FLA, XFL, SWF)**: `fla2d.js` (leitor) + `fla-ext.js` (extras). Lê `.fla` CS5+ (zip de XFL), `.zip` de XFL (com ou sem pasta no topo) e a **pasta** do XFL (📁 Pasta XFL na aba 📦). Importa todas as vistas (quadros-chave do símbolo principal) como `angulos`, camadas→partes, pivôs→articulações, bocas/olhos/asas→variantes, bitmaps PNG/JPG do `LIBRARY/` e o movimento do palco (posição/rotação/escala com interpolação) como chaves. Exporta (`Fla2D.exportar`, botão ⬆ Exportar .fla na aba 📦) um `.fla`/XFL: um símbolo por puppet, camada por parte ("Pai ► Filho"), cabeça como símbolo com boca/olhos aninhados, movimento como interpolação clássica. **Nunca executa ActionScript.** SWF (zlib, LZMA e sem compressão): formas vetoriais viram SVG→partes (lista de exibição do 1º quadro, sprites abertos), mais imagens embutidas; ActionScript só é contado. Poses animadas do puppet no palco (quadros internos do símbolo, inclusive movie clips) viram chaves de rotação `p:<parte>`. Limites reais: `.fla` binário antigo (CS4-, formato fechado) e bitmaps `.dat` do Flash não; tweens `<Motion>` do CS4+ e translação das partes não são lidos; SWF só 1º quadro (gradientes e bitmaps nos preenchimentos funcionam); exportação não validada no Adobe Animate (só ida e volta na Astra). Teste: `python estudio-2d/teste-fla.py`.
  - **Motor de animação (nucleo2d.js)**: além de rotação por parte (`p:<id>`), trilhas `px:`/`py:` (posição local), `ps:` (escala, acumulada pela hierarquia) e `pa:` (transparência 0..1, acumulada); interpolação linear/suave/entrada/saída/degrau e chaves independentes por propriedade. Sem trilhas, o comportamento é idêntico ao anterior.
  - **Importação animada**: FLA/XFL lê tween clássico (aceleração, direção/voltas de rotação, transparência, ponto de giro) e vira chaves por parte (`F.aplicarPoses`, `F.serieChaves` descarta chaves repetidas/colineares). SWF lê TODOS os quadros (PlaceObject2/3 com move/replace, RemoveObject, cxform de alfa, sprites aninhados no próprio ritmo) e cada camada achatada vira parte animada (`animaSWF`). Scripts (ActionScript/DOMFrame) nunca são executados.
  - **Formatos Flash antigos (pesquisa, nada instalado)**: o JPEXS FFDec (código aberto, Java) exporta SWF → FLA/XFL pela linha de comando (`ffdec -export xfl <pasta_saida> arquivo.swf`; também `fla`); a v26.4 detecta tweens clássicos e de movimento. Fluxo sugerido, por conta do usuário e com autorização: SWF antigo → FFDec → XFL → botão 📁 Pasta XFL da Astra. FLA binário antigo (CS4 ou anterior) não é lido pelo FFDec (ele só exporta FLA) nem pela Astra.
- **Estúdio Pro (botão 🚀 no topo ou Ctrl+K)**: `estudio-pro.js` (motor) + `estudio-pro-ui.js` (gaveta com busca). Curvas Bézier editáveis/mola/quique (`bz:x1,y1,x2,y2` nas chaves) · IK em cadeia FABRIK com alvo animável (`o.iks`, trilhas `ikx:`/`iky:`) · malha de deformação (flexão `pm:`, onda `pw:`, vértices livres) · desenho vetorial (caneta Bézier, lápis suavizado, pincéis liso/cone/tinta/spray, nós editáveis, degradê) · máscaras (`mascaraV`, forma/caminho/imagem, invertida; a máscara antiga `mascara` da biblioteca continua) · brilho/sombra projetada · cebola avançada · faixas de áudio multifaixa (`cena.faixas`) com sincronia labial automática · clipes reutilizáveis e espelhados (`P.clipes`) · episódios (`P.episodios`) · versões no aparelho · sequência PNG (.zip) · comandos de pose por texto (offline, viram chaves) · modo leve automático para o Ally. Vídeo exportado mistura as faixas de áudio; IA local (Ollama) sugere passos que são validados. Testes: `teste-pro.py` (25 checagens no navegador) e a lógica em Node. Campos novos são opcionais: projetos antigos abrem iguais.
- **Exportação**: vídeo MP4/WebM em tempo real (MediaRecorder); a aba precisa ficar visível.
- **Não feito**: deformação de malha (warp) do Flash; teste real no MacBook.

## Controle autônomo (`astra-nucleo\controle`)

`controle.ps1 <ação>`: `status`, `autorizar -Apps godot -Minutos 20 -Entrada`, `revogar`, `parar` (emergência; também arquivo `dados\controle\PARAR` ou Ctrl+Alt+Pause/End com `vigia`), `liberar`, `tela`, `visao`, `tecla`, `texto`, `clique`, `metricas`, `log`, `jogar-teste`, `abrir`, `ciclo`.

- `ciclo`: só em cópias; backup → testa (Godot `--quit-after`, Roblox verificação Luau, mod `compileJava`) → joga a cópia e olha a tela (FPS, tela preta/congelada) → chama `corretor-ia.ps1` → repete.
- Correções de 22/12: o ciclo liga o Ollama se estiver desligado e para logo se o corretor recusar; o corretor mantém o recuo original das linhas (antes quebrava GDScript); `Nativo.Frente` insiste no foco (AttachThreadInput, minimizar/restaurar) e, sem foco, a tecla vai pela fila da janela do jogo; falha ao olhar a tela aparece no resultado em vez de sumir.
- Validado em 22/12 com `dados\areas\teste-controle\quebrado-ia4` (bug proposital `vv.x`): achou, corrigiu com qwen2.5-coder, testou, jogou e **passou**; a parada de emergência bloqueou tecla e revogou a autorização.
- Limite conhecido: cena parada pode ser marcada como "congelada" (falso positivo).

## Autonomia (`astra-nucleo\autonomia`, 22/12)

Motor em **Node puro** (Node 18+, sem pacotes; igual no Windows e no Mac): `autonomia.js` (biblioteca), `astra-auto.js` (linha de comando), `teste-autonomia.js` (19 testes com Ollama falso em 127.0.0.1), `LEIA-ME.md`.
Ciclo testar → achar erro → modelo local corrige → conferir → gravar → testar, com limites (tentativas, minutos, tokens, erro repetido), fila que sobrevive a reinício, edição de trecho por objetivo (desfaz sozinha se quebrar testes) e **melhorar a própria Astra**: copia `astra-nucleo` e `estudio-2d` (só `.js/.html/.css/.md/.json/.txt`) para `dados\areas\astra`, conserta a cópia e só aplica ao original com `aplicar --confirmo` (sintaxe ok, original inalterado desde a cópia, backup, desfazer). Regras impostas em código: só cópias, IA só em 127.0.0.1, sem Java/Minecraft aberto, nunca `.ps1/.cs/.cmd/.sh`, recusa recursos perigosos, parada de emergência pelo mesmo `dados\controle\PARAR`, registro em `registro.txt`. O motor não entra na cópia, então a IA não edita as próprias regras.
Tarefas (23/12): `tarefas.js` (plano em JSON → passos com blocos BUSCAR/TROCAR → portão funcional `funcional.js` → autocorreção → memória em `dados\autonomia\memoria.json` → recuperação de tarefa interrompida), `api.js` (operações chamadas pela interface), `servidor-auto.ps1` (ponte do servidor: rotas `GET/POST /api/auto`, roda o Node em segundo plano) e `autonomia-ui.js` (painéis em Início › Melhorar a Astra, Alterações e Controle autônomo). Tipos: funcionalidade, bug, interface, otimizar; alvos: Astra, Estúdio 2D (projeto `estudio2d`), Godot e mod (portão best-effort). A IA **não** edita `.ps1/.cs/.cmd/.sh/.exe`, `teste*`, `REGRAS-SEGURANCA`/`REVISAO-SEGURANCA`/`PROJETO*.md`, `servidor*`, nem linhas de segurança (X-Astra, PARAR, aplicar, ehCopia…); os testes do portão vêm da pasta ORIGINAL. Aplicar ao original = botão "Revisar e aplicar" já existente (você aprova; backup e desfazer). Parada de emergência: botão na aba Controle (também liga o `PARAR`).
Testes: `teste-autonomia.js` (19), `teste-tarefas.js` (20), `teste-api.js` (7), `teste-atualizar.js` (6), `teste-ui/teste-ui.py` (9, navegador de verdade + servidor `teste-ui/servidor-mock.js`). Todos passaram no Mac/Linux.
Atualizar a Astra (23/12): na aba Controle autônomo › "Atualizar a Astra" (ou `node autonomia\astra-auto.js atualizar --de <pasta nova>`): "Ver" mostra o que muda e avisa se mexe em scripts/segurança/autonomia; "Aplicar" só depois de ver, com confirmação, backup em `dados\aplicacoes\atualizacao\…`, respeitando a parada; "Desfazer a última" volta tudo. Não baixa nada (você põe a pasta nova no PC), não toca em `dados`/`projetos.json`, não apaga. O `aplicar` da cópia recusa arquivo protegido e linha de segurança sem `--aceito-seguranca`.
Node portátil: `preparar-node.ps1` (LTS suportada, 22+; oficial, SHA256; destino `ferramentas\node` na raiz do repositório, onde o servidor procura) — autorização do dono já dada, usa `-Sim`.
No Ally, dois cliques em `astra-nucleo\validar-autonomia.cmd`: prepara o Node, testa a ponte PowerShell (`testar-ponte.ps1`: carrega `servidor-auto.ps1` e chama o motor, sem abrir a Astra) e roda `autonomia\validar-real.js` (4 tarefas simples + 2 bugs plantados no código REAL do Estúdio 2D, julgados pelos testes reais; grava `dados\autonomia\validacao-real.json`).
Testes (todos passam no Mac/Linux): `teste-autonomia` 19, `teste-tarefas` 20, `teste-api` 7, `teste-atualizar` 8, `teste-gates` 5 (Godot/Gradle com executáveis falsos), `teste-desafios` 27 (javac real), `teste-ui/teste-ui.py` 10.
Não é pendência: `mac-web/servir.js` serve só o Estúdio 2D (Mac/iPad) e não tem projetos; a autonomia mora no servidor da Astra (Ally), de propósito (menos superfície de ataque).
**Falta (só dá no Ally, não há como fazer aqui)**: rodar `validar-autonomia.cmd` e ver o resultado do Qwen real e a ponte PowerShell (o PowerShell nunca foi executado fora do Ally); depois fechar e abrir a Astra. O Godot e o Gradle de verdade nunca rodaram (a lógica foi testada com falsos).

### Desafios de jogos complexos (23/12, `autonomia\desafios.js` + pasta `desafios\`)
17 desafios inéditos de dificuldade crescente (níveis 1–5): **Java/Minecraft** `j1..j8`, **Luau/Roblox** `l1..l4`, **Godot/GDScript** `g1..g5`; cobrem inventário, NPC/diálogo/missão, mapas procedurais, física, IA de inimigos (BFS, máquina de estados), multiplayer (servidor autoritativo, previsão/reconciliação, anti-trapaça), progressão/salvamento e integração de várias mecânicas (`j8`, multi-arquivo).
Cada desafio: `desafio.json`, `inicio\` (o que a IA recebe), `solucao\` (referência, só para validar) e `testes\` (Java/Luau) ou `tests\` (Godot) — **escondidos da IA**: o portão usa os testes da pasta ORIGINAL do desafio e a IA não consegue editar pasta `tests/` ou `testes/` (`PROTEGIDOS`). Protocolo dos testes (igual nas 3 linguagens): `ASTRA_OK nome`, `ASTRA_FALHA nome: motivo`, `ASTRA_RESUMO ok= falha= ms=`.
**Compilar não aprova**: o portão (`funcional.js`) agora roda os testes de comportamento (`perfilJava/perfilLuau/perfilGodot/perfilGradle`). Tarefa que só passa na compilação/análise (sem teste de comportamento) termina em **`sem_prova`** (não aprovada). Com `orcamento.exigeVerde` (desafios), depois dos passos roda uma **verificação final**; se ainda falha, a IA recebe só os testes que falham + um trecho da saída e faz até 2 **rodadas de reparo** (replanejamento). Falha é comparada pelo NOME do teste (os números da mensagem mudam a cada tentativa).
Compreensão e aprendizado: mapa do projeto (arquivos + assinaturas) e trecho do documento do jogo (DOCUMENTO.md/GDD.md/README.md) entram no plano, no reparo e em cada passo; erro resolvido numa nova tentativa vira lição **geral da linguagem** (`projeto '*'`) além da lição do projeto.
Medidas (`desafios rodar`): resolvido (re-verificado por portão independente), tokens (e por desafio resolvido; **externos = 0**), tentativas, reparos, arquivos tocados, tempo, ms dos testes (desempenho do código gerado), nota de qualidade do código (TODO/FIXME, prints de depuração, linhas longas, código repetido), pontuação de **autonomia** ponderada por nível, e `aprendizado` (mesmo desafio 2x: economia de tokens pela memória). Relatório JSON em `dados\autonomia\desafios-*.json`.
Comandos: `node autonomia\astra-auto.js desafios listar|validar|rodar|aprendizado [--lang java|luau|godot] [--nivel N] [--nivel-max N] [--id x]`. `validar` exige que o começo FALHE e a solução PASSE (com as ferramentas reais); `rodar` só roda desafio validado com ferramenta real, em cópia isolada (`dados\areas\des-*`), só IA local, parada de emergência e Java aberto checados.
Validado aqui (Mac/Linux): Java J1–J8 com `javac` real; Luau L1–L4 só a LÓGICA num Lua comum (`lua-shim.lua`, via `texlua`); pipeline inteiro (plano → passos → verificação → reparo → aprovação por teste) com um modelo-oráculo = solução de referência, incluindo plano incompleto, erro na 1ª tentativa, modelo ruim e tentativa de editar testes (`teste-desafios.js`, 27 testes). **Não validado aqui**: Godot G1–G5 e o `luau-analyze` (sem Godot/Luau neste ambiente), e o Qwen real. No Ally: `astra-nucleo\validar-jogos.cmd` (confere os 17 desafios com as ferramentas reais e roda o Qwen nos níveis 1–3; `--nivel-max 5` para tudo). Se algum desafio Godot/Luau falhar na conferência, o erro é do arquivo do desafio (não da IA): mande `desafios-*.json`.

## Estado e pendências

- Feito e testado: itens acima (servidor de teste na porta 8760; 51/51 testes do estúdio; mod novo compila em ~31 s).
- Pendente: bateria completa do núcleo (falta o projeto `brinq`); importar sozinho todas as vistas de um `.fla` com várias (hoje só a primeira); deformação de malha; tudo do MacBook; Astral segue suspenso.
- Depois de mudar o servidor ou o app, é preciso **fechar e abrir a Astra** para valer.

## Servidor Node.js e outros aparelhos (23/12/2026)

`astra-nucleo/node/` (sem dependências, Node 18+): `servidor.mjs` (porta 8737, só 127.0.0.1), `projetos.mjs` (porte das rotas de projetos/cópia/aplicar/desfazer), `rede.mjs` (rede local HTTPS **desligada por padrão**, PIN + aprovação, token por aparelho), `sync.mjs` (projetos do Estúdio 2D entre aparelhos), `web/` (PWA, pareamento, `rede.html`), `testes.mjs` (`node --test`, 7 testes), `LEIA-ME.md`. O servidor do Windows (`servidor.ps1`) não foi alterado. No Estúdio 2D: `toque-ui.js` (pinça, 2 dedos, Apple Pencil) e `sync-ui.js` (☁ Aparelhos). Só do Windows (501 no Node): compilar mod, Godot/Blender, imagem/vídeo, controle de tela, busca de puppets. **Não testado em iPhone/iPad reais nem em Safari.**

## Git

Repositório `sophcs14/astra` (branch `main`), raiz em `EclipseLink-src`. Ficam fora: `ferramentas`, `backup`, `astra-nucleo/dados`, `puppets-baixados`, executáveis e `*.antes-*`. Não enviar `projetos.json` nem pastas de `projetos` do usuário sem perguntar.

**Astra.app para Mac (23/12/2026):** `astra-nucleo/mac/` agora liga o servidor Node (`node/servidor.mjs`) em vez do PowerShell (PowerShell 7 só como reserva); `preparar-node-mac.sh` instala o Node 22 só para a Astra (SHA-256 oficial, sem senha); menu Janela › Rede e aparelhos. Lançador testado no Linux com janela simulada; `swiftc`, `.dmg` e assinatura **não foram testados** (só no Mac: `bash astra-nucleo/mac/montar-mac.sh`).

**Mac sem avisos falsos (23/12/2026):** `liberar-astra.command` foi removido (apagava a quarentena). `montar-mac.sh` compila local (arm64+x86_64), gera `MANIFESTO.sha256`, assina ad hoc (grátis, `ASTRA_ASSINATURA` para outra identidade), verifica e grava em `saida/<data>` sem apagar nada. `instalar-mac.sh` (pede confirmação, renomeia Astra.app existente), `verificar-mac.sh` e `diagnosticar-mac.sh` (só leem). Nunca mexem em quarentena/Gatekeeper. Testado só com ferramentas simuladas no Linux; falta validar em Mac real.

## Atualizador integrado (23/12/2026)
Configurações › Atualização da Astra: verificar (manual e a cada 24 h), novidades, atualizar com autorização, progresso, histórico e voltar. Fonte única: github.com/sophcs14/astra via git do aparelho (sem token). Manifesto SHA-256 assinado com Ed25519 (chave fixada com a sua confirmação), testes antes de trocar, backup e restauração automática, partes independentes, preserva dados/projetos/puppets/memórias/modelos/configurações. Mac: montar-mac.sh → verificar-mac.sh → instalar-mac.sh (ASTRA_SIM=1). Ally: troca no lugar + criar-exe.ps1 opcional. Nunca desliga Defender/Gatekeeper/firewall nem remove quarentena. Detalhes em astra-nucleo/autonomia/LEIA-ME.md.
