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

## Desafios de jogos e medição de autonomia (`desafios.js`)

- `node astra-auto.js desafios listar|validar|rodar|aprendizado [--lang java|luau|godot] [--nivel N] [--nivel-max N] [--id x] [--modelo m]` (no Ally: `..\validar-jogos.cmd`).
- 17 desafios em `desafios\<linguagem>\<id>\{desafio.json, inicio, solucao, testes|tests}`. Os testes ficam FORA da cópia que a IA recebe; o portão os usa da pasta original e a IA não pode editar `tests/`/`testes/`.
- Aprovação = testes de comportamento passando (protocolo `ASTRA_OK/ASTRA_FALHA/ASTRA_RESUMO`), re-verificados por um portão independente ao fim. Só compilar/analisar dá `sem_prova`.
- Reparo automático: depois dos passos, se os testes ainda falham, até 2 rodadas de replanejamento com os testes que falham (e só um trecho da saída, para economizar tokens).
- Memória: lições do projeto e lições gerais da linguagem (erro resolvido numa nova tentativa). `aprendizado` mede a economia de tokens da 2ª rodada.
- Relatório (`dados\autonomia\desafios-*.json`): resolvido, tokens (externos sempre 0), tentativas, reparos, arquivos tocados, tempo, ms dos testes, qualidade do código, autonomia ponderada por nível.
- `lua-shim.lua`: confere só a LÓGICA dos desafios Luau num Lua comum quando não há `luau.exe` (não confere tipos). Godot e `luau-analyze` só no Ally.
- Testes: `node teste-desafios.js` (javac real + modelo-oráculo).
