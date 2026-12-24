# Autonomia da Astra (Node, Windows e Mac)

Motor que deixa a Astra trabalhar sozinha **sem sair das suas regras**: só em cópias, só IA local (Ollama em 127.0.0.1), com limites, registro e parada de emergência.
Não depende de PowerShell, de Windows nem de outra IA: é Node puro, sem pacotes (precisa do **Node 18 ou mais novo**; não foi instalado nada).

Estado (22/12/2026): testado no Linux com um Ollama de mentira (`node teste-autonomia.js` → 19/19). **Ainda não rodou no Ally nem com o qwen2.5-coder real.**

## O que faz

| Comando | Para quê |
|---|---|
| `ciclo --projeto <cópia>` | testa → acha o arquivo/linha do erro → pede a correção ao modelo local → confere → grava → testa de novo. Para sozinho por: passou, N tentativas, minutos, tokens, mesmo erro 3 vezes, recusa de segurança, parada |
| `editar --projeto <cópia> --arquivo x --linha N --objetivo "…"` | muda um trecho por pedido em texto; se os testes quebram depois, **volta tudo sozinho** |
| `enfileirar` / `trabalhar` | fila em `dados/autonomia/fila.json`; sobrevive a queda ou reinício (o que ficou "rodando" volta a pendente) |
| `melhorar` | copia o código da Astra (`astra-nucleo` e `estudio-2d`, só `.js/.html/.css/.md/.json/.txt`) para `dados/areas/astra-cli` (separada da cópia "astra" que o servidor gerencia), conserta a cópia no ciclo e mostra as diferenças |
| `diferencas` → `aplicar --confirmo` | só aplica ao original depois de você revisar; confere sintaxe da cópia, recusa se o original mudou depois da cópia, guarda backup |
| `desfazer <id>` / `desfazer-aplicacao <lote>` | volta o que a IA mudou / o que foi aplicado |
| `parar` / `liberar` / `status` | parada de emergência (cria `dados/controle/PARAR`, o mesmo arquivo do controle de tela) |

Exemplos (a partir de `astra-nucleo/autonomia`):

```
node astra-auto.js status
node astra-auto.js ciclo --projeto ..\dados\areas\meu-jogo --cmd C:\...\godot.exe --headless --path . --quit-after 60
node astra-auto.js melhorar
node astra-auto.js diferencas
node astra-auto.js aplicar --confirmo
```

`--cmd` pega tudo que vem depois como o comando de teste (programa e argumentos, **sem shell**) e ele vai para o registro. Sem `--cmd`, o teste é a conferência de sintaxe dos `.js` (`node-check`).

## Regras que o motor impõe (todas testadas)

- **Só cópia**: pasta dentro de `dados/areas/…` ou chamada `teste-…`/`copia-…`. Original e pastas como `testes` são recusados.
- **IA só local**: endereço do modelo precisa ser 127.0.0.1/localhost. Sem Ollama ligado, ou com Java/Minecraft aberto, o ciclo recusa.
- **Tipos de arquivo**: projetos comuns `.gd .java .luau .py`; cópia da Astra `.js .html .css .md .json .txt`. Nunca `.ps1 .cs .cmd .sh`.
- **O próprio motor não se edita**: `autonomia/` não entra na cópia da Astra, então a IA local não consegue mudar as regras que a limitam.
- **Conferência da resposta**: sem bloco de código → nada grava; recurso perigoso novo (OS.execute, child_process, eval, rede, delete…) → recusa; apagar mais de 40% do arquivo → recusa; não mexer na linha do erro → recusa; arquivo grande usa só ±20 linhas, mantendo recuo e quebra de linha final.
- **Caminhos**: sem `..`, atalhos, pastas protegidas (`.git`, `node_modules`, `dados`…), `.env`/chaves.
- **Parada**: checada antes de cada passo; se pedirem parada enquanto o modelo pensa, a resposta é descartada.
- **Registro**: tudo em `dados/registro.txt` com `[autonomia]`; relatório de cada execução em `dados/autonomia/execucoes/`.

## Limites conhecidos

- A conferência `node-check` só pega erro de sintaxe, não de lógica. Para valer mais, use `--cmd` com os testes reais (`python estudio-2d/teste-mlp.py`, Godot `--quit-after`, `gradlew --offline compileJava`).
- O servidor (`servidor.ps1` + `servidor-auto.ps1`) e a interface (`autonomia-ui.js`) já chamam o motor, mas o lado PowerShell **nunca foi executado** (feito num Mac, sem PowerShell). A interface foi testada num navegador real com servidor de teste (`teste-ui/`). Teste no Ally e reinicie a Astra.
- Tarefas (`tarefas.js`/`api.js`): plano → passos → portão funcional → autocorreção → memória → recuperação. A IA não edita arquivos de segurança nem o motor; veja `PROTEGIDOS` e `SEG` em `autonomia.js`.
- Node portátil: `powershell -File ..\preparar-node.ps1` (pergunta antes de baixar; oficial, SHA256). Validar o Qwen real: `node validar-real.js`.
- Modelo de 7B conserta erros pequenos e localizados; não espere refatoração grande.
- Aplicar ao original continua sendo um passo seu (`--confirmo`). Isso é de propósito.

## Atualizar a Astra e delegar à IA local

- `node astra-auto.js atualizar --de <pasta nova>` (mostra) → `--confirmo` (aplica com backup) → `desfazer-aplicacao <lote>` (volta). Detalhes em `atualizar.js`; testes em `teste-atualizar.js`.
- Delegar: aba Alterações/Início › "Planejar e executar" (ou `api criar`). A IA local planeja e edita a cópia; você só lê "Ver o que mudou" e aprova em "Revisar e aplicar". Nenhum token externo é usado.
- Na interface: Controle autônomo › "Atualizar a Astra" (ver → aplicar → desfazer).
- Validar o Qwen real e a ponte PowerShell: `..\validar-autonomia.cmd` (Ally). Os portões Godot/Gradle têm testes com executáveis falsos (`teste-gates.js`).

## Atualizador integrado (Configurações › Atualização da Astra)
Botão **Verificar atualizações** (e verificação automática a cada 24 h, só consulta, nunca aplica), versão atual/nova, novidades, **Atualizar Astra** com barra de progresso por etapas
(consultar → baixar → conferir assinatura → testar → backup → instalar → compilar no Mac → concluir), erros legíveis, histórico e **Voltar à versão anterior**.
- **Fonte**: só `https://github.com/sophcs14/astra` (https; qualquer outra origem é recusada). O repositório é privado: usa o `git` do aparelho com as credenciais que você já tem (Git Credential Manager / Chaves do macOS). **Nenhum token é lido, guardado ou escrito.**
- **Integridade, origem e assinatura**: `MANIFESTO-VERSAO.json` traz o SHA-256 de cada arquivo e é assinado com **Ed25519**. Arquivo alterado, arquivo extra ou faltando, versão do manifesto diferente → recusa. Na 1ª vez a Astra mostra a **impressão digital** da chave e só a fixa com a sua confirmação; depois, assinatura de outra chave é recusada. Sem assinatura válida só com a caixa "aceitar sem assinatura".
- **Testes antes de trocar**: a versão nova é baixada para `dados/atualizacao/stage`, confere-se a sintaxe (JS/JSON) e rodam os testes listados em `versao.json`. Falhou → nada é trocado.
- **Backup e restauração automática**: antes de trocar, copia os arquivos que serão substituídos para `dados/atualizacao/backups/<data>-<versão>`; troca por arquivo (atômico), confere SHA-256 e roda um teste real da versão instalada; se algo falhar, **restaura sozinho** (arquivo criado pela atualização é guardado em `novos-removidos`, não apagado). **Voltar** restaura um backup e guarda o estado de agora antes.
- **Preserva** `dados/`, `projetos.json`, projetos, `puppets-baixados`, memórias, modelos de IA e configurações (nunca entram na lista). Nunca apaga arquivo.
- **Partes independentes**: Núcleo, Motor de autonomia, Estúdios, Ferramentas (marque só o que quer).
- **Mac**: reaproveita o que já funcionou: `mac/montar-mac.sh` (compila localmente, assinatura ad hoc) → `verificar-mac.sh` → `instalar-mac.sh` (com `ASTRA_SIM=1`, que só pula "continuar"/"abrir" porque você já autorizou na tela; a pergunta de reassinar continua sua). O Astra.app antigo fica como `Astra.app.anterior-<data>`. Não remove quarentena, não desliga Gatekeeper. Pede para fechar a Astra.
- **Ally/Windows**: a Astra roda da pasta do repositório; troca os arquivos no lugar e, se o lançador (`lancador/*.cs`) mudou e você marcou, roda o `criar-exe.ps1` existente (que guarda o .exe antigo em backup; se falhar, o atual continua).
- **Autorização**: `atualiza_iniciar` e `atualiza_voltar` exigem `autorizo:true` (caixa + botão); a parada de emergência vale. Verificar/atualizar rodam em segundo plano (`node astra-auto.js atualiza-rodar`); a tela consulta `atualiza_estado`.
- **Dono (publicar versão)**: `node astra-auto.js liberar-versao --gerar-chave <arq.pem>` (uma vez; o arquivo fica FORA do repositório) e `node astra-auto.js liberar-versao --versao 1.1.0 --chave <arq.pem> --novidade "texto|outro"`; depois `git add -A`, commit e push. Sem isso o repositório não tem manifesto e a Astra só aceita com "sem assinatura".
- Mac: rota `/api/auto` só local e só `atualiza_*` em `node/servidor.mjs`. Testes: `teste-atualizador.js` (24, repositórios git locais), `node/testes.mjs`, `teste-ui` (painel).

## Desafios de jogos e medição de autonomia (`desafios.js`)

- `node astra-auto.js desafios listar|validar|rodar|aprendizado [--lang java|luau|godot] [--nivel N] [--nivel-max N] [--id x] [--modelo m]` (no Ally: `..\validar-jogos.cmd`).
- 17 desafios em `desafios\<linguagem>\<id>\{desafio.json, inicio, solucao, testes|tests}`. Os testes ficam FORA da cópia que a IA recebe; o portão os usa da pasta original e a IA não pode editar `tests/`/`testes/`.
- Aprovação = testes de comportamento passando (protocolo `ASTRA_OK/ASTRA_FALHA/ASTRA_RESUMO`), re-verificados por um portão independente ao fim. Só compilar/analisar dá `sem_prova`.
- Reparo automático: depois dos passos, se os testes ainda falham, até 2 rodadas de replanejamento com os testes que falham (e só um trecho da saída, para economizar tokens).
- Memória: lições do projeto e lições gerais da linguagem (erro resolvido numa nova tentativa). `aprendizado` mede a economia de tokens da 2ª rodada.
- Relatório (`dados\autonomia\desafios-*.json`): resolvido, tokens (externos sempre 0), tentativas, reparos, arquivos tocados, tempo, ms dos testes, qualidade do código, autonomia ponderada por nível.
- `lua-shim.lua`: confere só a LÓGICA dos desafios Luau num Lua comum quando não há `luau.exe` (não confere tipos). Godot e `luau-analyze` só no Ally.
- Testes: `node teste-desafios.js` (javac real + modelo-oráculo).

## Teste de "jogo profissional" (l5-rpg-completo)
Nível 8, Luau: 6 módulos integrados (inventário com pilhas, combate com RNG determinístico e crítico, loja tudo-ou-nada, missões, save com versão e checksum, ciclo de jogo), 5 arquivos a completar e 23 testes de comportamento. Conferido aqui em Lua comum (começo falha 22, solução passa 23) e `node teste-mutantes.js` prova que os testes pegam 20 de 20 erros plausíveis (`mutantes.json`). Quem resolve é o Qwen no Ally: `validar-jogos.cmd --id l5` (o padrão `--nivel-max 3` não inclui o l5).
