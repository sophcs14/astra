# Plano de teste controlado do Astral 1.3.0

**Situação em 19/12/2026:** fase 1 concluída sem falhas (relatórios em `testes\fase1-*.txt`). As fases 2 a 5 não foram executadas e dependem da sua autorização. O passo a passo com o Mac está em `TESTE-COM-O-MACBOOK.txt`.

Cada fase precisa da sua autorização e só começa se a anterior passar. Qualquer falha, alerta do Defender ou comportamento inesperado encerra o teste.

**Preparo em 20/12/2026 (nada executado):** `testes\conferir-preparo.ps1` (só leitura) confere manifesto, pacote, cliente, portas, Defender e firewall; resultado: PRONTO. A fase 2 usa `testes\fase2-local.ps1 -Autorizado`, com um cliente compilado em `build\fase2` para o Astral 1.3.0. O roteiro só confere a sintaxe e recusa rodar sem `-Autorizado`. Ele roda em uma pasta nova a cada vez, fecha só o Astral que abriu e encerra se houver conexão fora do aparelho, alerta do Defender ou `build\fase2\parar.txt`.

**Para interromper a qualquer momento:** PARAR TUDO ou Ctrl+Alt+P (corta as conexões), fechar a janela do Astral (encerra o programa), ou, na fase 1, fechar a janela do roteiro ou criar `build\isolado\parar.txt` (nessa fase a janela do Astral não aparece na tela).

| Fase | O que acontece | O que fica desligado | Passa se |
|---|---|---|---|
| 1a. Sonda | `testes\fase1-isolada.ps1 -Autorizado -Etapa sonda` abre só um programa pequeno dentro do isolamento e confere os limites. **O Astral não é aberto.** | Tudo, inclusive o Astral. | O Windows confirmar o isolamento e o localhost funcionar dentro dele. |
| 1b. Astral isolado | O mesmo roteiro com `-Etapa astral` repete a sonda e, só se ela passar, abre o Astral com `--teste`, faz pedidos inválidos e fecha. Cerca de 1 minuto. | Rede local, internet, tela, arquivos, comandos, imagens, provedores, medidor. | Todos os itens passarem e o Defender não detectar nada. |
| 1c. Testes completos isolados | O roteiro com `-Etapa testes` repete a sonda e roda 115 verificações de segurança e 100 de pastas e comandos. Os testes podem abrir programas inofensivos, presos no mesmo isolamento. | Rede local, internet e captura de tela. | Nenhuma falha e nenhum alerta. |
| 2. Pareamento no próprio Ally | Ainda com `--teste`, o cliente de teste pareia e lê métricas. Você confere as palavras e toca em Permitir ou Recusar. | Os mesmos da fase 1. | Recusar bloquear, permitir funcionar, PARAR TUDO cortar na hora, "Aceitar novos dispositivos" desligar sozinho. |
| 3. MacBook, só métricas | Astral normal na rede Wi-Fi privada. Parear o Mac e ver CPU, RAM e jogo. | Você recusa tela e arquivos. Nenhuma pasta autorizada, então comandos não têm onde rodar. | Conexão, reconexão e desligamento funcionarem. Outro aparelho não ver o nome do Ally depois do pareamento. |
| 4. Tela | Pedir a tela, recusar uma vez, permitir outra, parar pelo Ally. | Comandos e arquivos. | Nenhuma imagem antes do Permitir nem depois do Parar. |
| 5. Pasta de teste | Uma pasta vazia criada para isso, primeiro em Observação, depois em Assistido, com um comando inofensivo. | Modos Experimental e Autônomo. | Cada alteração e comando pedir aprovação, com backup e auditoria. |

## Isolamento da fase 1

Quem impõe os limites é o Windows (AppContainer), não o código do Astral. Não exige administrador, firewall, Defender nem instalação.

| Limite | Imposto por |
|---|---|
| Sem internet e sem rede local | AppContainer sem nenhuma capacidade de rede |
| Localhost só com o cliente de teste, que roda no mesmo isolamento | AppContainer |
| Não abre outro programa | Grupo de 1 processo e proibição de filhos |
| Não lê seus arquivos pessoais nem o resto do projeto; só grava em `build\isolado` | AppContainer |
| Fecha junto com o roteiro | Grupo de processos |

O que não é garantido:
- O Astral nunca é aberto sem isolamento como alternativa se algo falhar na fase 1.
- Nas etapas 1a e 1b nenhum programa filho pode ser aberto. Na etapa 1c são permitidos até 12 programas, todos no mesmo isolamento e no mesmo grupo.
- Se o Defender alertar durante o teste, o roteiro para tudo e só volta a rodar depois que alguém conferir e apagar `parar.txt`.
- Tela: o programa abre em uma área de trabalho separada e o modo de teste não carrega a captura. Isso não é um bloqueio absoluto do Windows contra captura.
- O isolamento ainda permite ler arquivos comuns do Windows, como todo aplicativo da Loja.
- O Windows e o Defender continuam podendo falar com a Microsoft e enviar uma cópia dos programas novos (Astral, Isolador e ClienteIsolado). Isso é do sistema, não do Astral.
- O `Isolador.exe`, que cria o isolamento, roda fora dele, com a sua conta comum.
- Durante o teste o Windows guarda um perfil `EclipseLink.TesteIsolado`, e dá a ele permissão só em `build\isolado`. Os dois são removidos no fim e o roteiro confere. Se o isolador for encerrado à força, a limpeza pode não acontecer; o relatório acusa a permissão que sobrar.
- A sonda usa só arquivos fictícios, criados e apagados pelo roteiro. Ela não toca na sua pasta de usuário nem em outros arquivos do projeto. Por isso, o bloqueio dos seus arquivos reais é deduzido do mesmo mecanismo, não testado neles.
- As fases 2 a 5 não cabem neste isolamento: precisam da janela visível ou da rede local.

Cuidados em todas as fases:
- Conferir antes `conferir-executavel.ps1`: o executável tem de corresponder ao código revisado.
- Se o firewall do Windows perguntar, cancele nas fases 1 e 2. Na fase 3, a decisão é sua: permitir só em rede privada, nunca em pública.
- Nada de Gravador, modelos de IA ou instalação do medidor. O Minecraft aberto não é tocado.
- Os dados da fase 1 ficam em `build\isolado\dados-teste` e os da fase 2 em `build\v130\dados-teste`, separados dos reais.

## 21/12/2026: Astral 1.3.1, somente visualização
Retomado a pedido do usuário. Só carrega métricas, diagnóstico, lista de aplicativos e tela (cada um com pedido no Ally; parar por Parar tela, PARAR TUDO ou Ctrl+Alt+P). Comandos, arquivos, envio de imagens e IA não são carregados (controle remoto desligado; não existe código de mouse ou teclado). Backup do 1.3.0 em `backup\astral-antes-somente-ver-20261221-1005`.
Fase 1 isolada repetida: segurança 118/118 (3 testes novos do perfil), pastas 100/100, Astral isolado 0 falhas, só localhost, Defender sem detecção. Pacote `pacotes\Astral-1.3.1-Windows.zip`. **A fase 5 deixa de existir** neste perfil. Fases 2 a 4 (reais) aguardam autorização.

21/12/2026 10:21 e 10:29: fase 2 rodada duas vezes (1.3.1). Nas duas, as perguntas do Astral expiraram em 60 s sem toque (registro: recusado por tempo), então a fase 2 NÃO está validada. Isolamento mantido: só localhost, nenhum programa filho, nada aberto ao fim, Defender sem detecção. O roteiro agora mostra as palavras do cliente numa janelinha no topo da tela.
21/12/2026 10:33: 3ª rodada. 1ª pergunta expirou (60 s); 2ª recebeu resposta em 46 s e terminou recusada (provável toque em Recusar). Permitir e PARAR TUDO ainda não testados. Isolamento, Defender e limpeza sem falhas.
**21/12/2026 10:37: FASE 2 VALIDADA (Astral 1.3.1)** com toques reais do usuário: Recusar impede (10:35), Permitir pareia e fecha novos pareamentos (10:36), métricas chegam, PARAR TUDO corta em segundos e ninguém reconecta (10:37, relatório fase2-20261221-103709.txt, 0 falhas). Só localhost, sem programa filho, Defender sem detecção. Próximo: fases 3 e 4 com o MacBook, com autorização.
21/12/2026: fases 3 e 4 ADIADAS até o usuário voltar para casa. Astral parado; Central com tela, monitor e funções remotas bloqueadas.
