# Revisão de segurança: Astral, Gravador e dependências (19/12/2026)

Método: leitura completa dos 16 arquivos C# do Astral, do Gravador, do Cliente de teste, do mod medidor (Java) e dos scripts de teste; consulta só de leitura ao Defender, firewall, inicialização automática e portas. O Astral 1.3.0 foi **executado só dentro do isolamento do Windows**, sem rede. O Gravador corrigido foi compilado, mas não executado.

## 1. Avisos do Defender

| Pergunta | O que os registros mostram |
|---|---|
| Houve ameaça? | Nenhuma detecção (eventos 1116/1117 ausentes, lista de detecções vazia). Verificação completa terminou às 00:20:55 de 19/12. |
| De onde vêm os avisos de nuvem? | 11 envios de amostra (evento 2050), todos de arquivos deste projeto: `Astral-0.2-Windows.zip`, `build\Astral.exe` (2), `pkg-astral\Astral.exe`, `Gravador.exe`, `WorkTest.exe` (2), `FormTest.exe`, `cfg.exe`, `mov.exe`, `mock2.exe`. |
| Por quê? | Causa provável: programas novos, sem assinatura digital e desconhecidos da Microsoft. O envio automático de amostras está ligado, então o Defender manda uma cópia. O evento não registra o motivo, por isso é uma conclusão, não um fato. |
| Avisos que apareceram na tela | Segundo a outra sessão do Claude, que cruzou os registros: os 9 avisos de 18/12 (18:03 a 23:34) surgiram de 0 a 3 s antes do envio de um arquivo deste projeto. O texto do aviso não fica registrado. Não refiz esse cruzamento. |
| Conteúdo que pode ter chamado atenção | `WorkTest.exe` traz comandos como "desligar o Defender" e "desligar o firewall" em texto, para provar que o Astral os **recusa**. Não são executados. |
| Histórico removido em 18/12 18:35 | Limpeza feita pela conta do sistema (SYSTEM), de itens anteriores a 03/12. |
| Itens ignorados | O registro do Windows **não guarda quais foram**; não foi possível identificá-los. As opções atuais deixam de fora unidades removíveis, e-mail e unidades de rede mapeadas. Outra causa possível é exclusão configurada: sem administrador não dá para ler a lista; você informou que não há nenhuma, e não existe política de exclusão no registro. |
| Configuração alterada em 18/12 20:23 | A proteção contra aplicativos indesejados passou de "só avisar" para "bloquear", ou seja, ficou mais forte. Nada neste projeto altera isso. |

## 2. O que não foi encontrado

Inicialização automática, tarefa agendada, elevação de privilégio, captura de teclado, acesso a câmera ou microfone, download de código, carregamento de código externo, ou conexão com a internet fora dos provedores de IA que você mesmo configurar no Ally. O Gravador só usa a rede interna do próprio aparelho (127.0.0.1), lê contadores de desempenho e grava um arquivo.

## 3. Falhas encontradas e corrigidas no código (Astral 1.2.1, Eclipse 0.10.1)

| Gravidade | Falha | Correção |
|---|---|---|
| Alta | As 3 palavras do pareamento podiam ser forjadas por um intermediário na mesma rede, testando chaves até coincidirem. | Compromisso antes do sorteio, uso único e limite de 10 tentativas por minuto. |
| Média | Quem conhecesse o identificador do Mac podia derrubar a conexão, sem ter a chave. | A conexão nova só substitui a antiga depois de provar a chave. |
| Média | Arquivos recebidos do Mac não tinham a marca "veio de fora", e o SmartScreen podia não avisar. | Marca gravada em arquivos e imagens. |
| Média | O nome do aparelho podia trazer quebras de linha e confundir a janela de autorização. | Texto limpo e limitado. |
| Média | Aceitar novos aparelhos ficava sempre ligado. | Desliga sozinho depois do primeiro pareamento. |
| Média | Um aparelho da rede podia ocupar memória e todas as vagas do servidor. | Limite de 16 KB antes da autenticação, prazo máximo e vagas por aparelho. |
| Média | Endereços públicos não eram recusados pelo próprio Astral (só pelo firewall). | Só este aparelho e a rede local são atendidos. |
| Média | DLL e programas do Windows podiam ser procurados na pasta do Astral (ex.: Downloads). | Só a pasta do Windows é usada. |
| Média | Conexões, tela, arquivos recebidos e envios a provedores não iam para a auditoria. | Agora vão. Sem registro, o envio a provedor não acontece. |
| Baixa | "Parar tudo" não interrompia um envio a provedor já em andamento. | Interrompe na hora. |
| Baixa | O provedor de imagens podia redirecionar o pedido para a rede interna. | Redirecionamento recusado. |
| Baixa | Gravador: sobrescrevia resultados, sem parada manual e sem validar dados. | Nunca sobrescreve, para com `parar.txt`, valida e limita. |
| Baixa | Cliente de teste gravava imagens da tela em disco. | Não grava mais. |
| Alta | Um aparelho já conhecido podia parear de novo sem passar pela janela do Ally; um intermediário aproveitaria isso para pular as palavras. | Atalho removido: todo pareamento exige as palavras e "Aceitar novos dispositivos" ligado. |
| Média | Qualquer aparelho da rede via nome, modelo, identificador e versão do Ally. | Só aparecem com "Aceitar novos dispositivos" ligado. O Mac pareado reconhece o Ally por uma marca que muda a cada consulta. |
| Média | Sites abertos no navegador podiam consultar o Astral. | Só a página do Eclipse, no próprio Mac, é aceita. |
| Média | Caracteres invisíveis podiam disfarçar nomes de arquivo, comandos e o motivo mostrado na aprovação. | Recusados em caminhos e comandos, removidos dos textos. |
| Baixa | A abertura de sessão informava o nome do Ally sem criptografia. | Vai só pelo canal criptografado. |
| Processo | A fila de testes abria Gravador, Astral e Minecraft sozinha, horas depois. | Exige `-Autorizado` em cada execução; `parar.txt` interrompe. |

### 3.1 Última revisão antes de executar (só leitura e compilação)

| Gravidade | Falha | Correção |
|---|---|---|
| Alta | No modo Autônomo, um arquivo sem extensão criado na pasta (ex.: `git`) podia ser executado no lugar do programa autorizado de mesmo nome. | Só `.exe`, `.com`, `.bat` e `.cmd` são aceitos; criar um deles sempre pede aprovação. |
| Média | Remover um aparelho fechava a conexão, mas um comando dele continuava rodando. | Remover também encerra comandos e recebimentos. |
| Média | O modo Experimental executava os comandos da lista sem perguntar, e a janela não dizia isso. | A janela informa e pede confirmação. |
| Média | Leitura e busca de arquivos autorizados não iam para a auditoria. | Agora vão. Sem registro, não há leitura. |
| Baixa | O aviso "arquivo que pode executar ações" podia ficar fora da área visível. | Aparece na primeira linha. |
| Baixa | Caracteres invisíveis podiam aparecer na prévia de uma alteração. | Trocados por um símbolo visível. |
| Baixa | Um pareamento aprovado e não concluído ficava guardado sem prazo. | Vale 3 minutos e não atravessa um reinício. |
| Baixa | Pedidos de pareamento recusáveis gastavam processamento antes de serem recusados. | As recusas vêm primeiro. |
| Baixa | O pareamento não avisava que o Mac lê o registro do Astral; ligar "Aceitar novos dispositivos" não era auditado. | Avisa e registra. |

Novo: `Astral.exe --teste` atende só este aparelho e não carrega tela, arquivos, comandos, imagens nem provedores.

### 3.2 Revisão da versão 1.3.0 (corrigida e testada no isolamento)

| Gravidade | Falha | Correção |
|---|---|---|
| Alta | PARAR TUDO podia esperar vários segundos por um Mac travado antes de parar os comandos. | Os avisos vão para uma fila e nunca esperam a rede. Medido: cerca de 0,1 s. |
| Alta | PARAR TUDO não era lembrado: reabrir o Astral liberava as conexões. | Fica salvo. Se o registro estiver ilegível, o Astral começa parado. |
| Média | Retomar conexões liberava também quem tinha sido desconectado individualmente. | O bloqueio individual continua até "Permitir de novo". |
| Média | Aceitar novos dispositivos não tinha prazo e se abria sozinho se a lista de confiáveis estivesse danificada. | Vale 10 minutos. Com a lista danificada, continua fechado. |
| Média | Um pedido do canal de eventos copiado da rede podia tomar o lugar do Mac. | Cada pedido vale uma vez. |
| Média | Quem conhecesse o identificador do Mac podia abrir sessões vazias. | O pedido de sessão exige a prova da chave. |
| Média | Um site podia apontar o próprio nome para o Ally e consultar o Astral. | Só endereços locais são aceitos como destino. |
| Média | Pedidos repetidos podiam vencer pelo cansaço, e um toque dado no jogo podia aprovar um deles. | Limite de 5 recusas em 5 minutos; "Permitir" só funciona após cerca de 1 segundo. |
| Média | O aviso de chave trocada podia ficar cortado na janela. | Vem primeiro, e a janela se ajusta ao texto. |
| Média | Um comando podia criar um filho antes de entrar no grupo encerrado por "Parar". | O comando já nasce dentro do grupo. |
| Média | O Mac recebia o registro do Astral e o título da janela do jogo sem pergunta. | Desligado por padrão; o controle fica na Central de segurança. |
| Média | A auditoria não percebia a remoção das últimas linhas. | A última marca fica guardada à parte, protegida pelo Windows. |
| Baixa | A lista de confiáveis ficava sem proteção no disco, e arquivos ilegíveis eram substituídos. | Protegida pelo Windows; o arquivo danificado é guardado. |
| Baixa | Uma queda no meio de uma alteração deixava arquivos pela metade. | Ao abrir, o Astral volta ao backup, sem tocar em trabalho mais novo. |
| Baixa | Uma falha da rede ou a suspensão podia deixar o Astral sem responder. | A porta e a descoberta são reabertas, e o Mac volta sozinho. |

A **Central de segurança** reúne conexões, permissões em uso, pastas liberadas, provedores, auditoria e tentativas recusadas.

### 3.3 Conexões previstas pelo código

| Conexão | Alcance | Quando |
|---|---|---|
| TCP 8765, entrada | Só endereços deste aparelho e da rede local; os demais são descartados | Sempre que o Astral está aberto |
| UDP 5353 (mDNS) | Rede local; informa só `eclipse-link.local` e o endereço | Astral aberto, modo normal |
| UDP 8766, entrada | Só este aparelho (medidor do Minecraft) | Astral aberto, modo normal |
| HTTP/HTTPS, saída | O provedor de conversa ou imagens que você configurar, e o endereço https da imagem devolvida por ele | Só se configurado; cada envio é auditado, sem nova pergunta |

Não há atualização automática, telemetria nem outro endereço no código.

## 4. Riscos que continuam

- Os programas não têm assinatura digital. O Defender deve continuar enviando amostras de cada versão nova, e não será desligado nem receberá exclusão por isso.
- Os arquivos do Astral ficam acessíveis a qualquer programa que rode com a sua conta do Windows. A auditoria detecta edição e corte, mas um programa desses ainda poderia refazer o registro inteiro.
- No modo Autônomo, um comando da sua lista executa o código da pasta com as permissões da sua conta. O bloqueio de comandos perigosos é uma segunda barreira, não uma garantia.
- A conversa usa HTTP com conteúdo criptografado pelo próprio Astral. Quem estiver na mesma rede não lê nem altera o conteúdo, mas pode atrapalhar ou derrubar a conexão.
- Depois de pareado, o Mac vê métricas e se o jogo está aberto sem nova pergunta. Registro e título da janela só se você ligar.
- Se a conexão cair durante a tela compartilhada, o mesmo Mac pode retomar por até 2 minutos sem perguntar. A janela de autorização avisa isso; Parar e PARAR TUDO cancelam.
- Com o Astral aberto, a rede local ainda percebe que existe um Astral neste endereço (a descoberta automática precisa disso). Nome, modelo, identificador e versão só aparecem enquanto "Aceitar novos dispositivos" estiver ligado. O próprio Windows pode anunciar o nome do aparelho na rede; isso não foi alterado.
- Segunda revisão: outra sessão do Claude leu o código de 18/12 e não achou nada malicioso. Ela não cobriu as correções das versões 1.2.1 e 1.3.0, os mods de terceiros nem todo o JavaScript do Eclipse, que também não foi revisado por inteiro aqui.
- Firewall: há regras do Windows que **bloqueiam** `build\Astral.exe` na rede privada. Elas não foram alteradas. O Mac não conecta ao Astral aberto a partir dessa pasta.

## 5. Dependências

- Astral, Gravador e Cliente: só componentes do .NET Framework do Windows, com assinatura da Microsoft válida. Nenhuma biblioteca de terceiros.
- Medidor: só classes próprias no arquivo `.jar`. Lê FPS, ticks, memória e condições da cena; envia apenas a 127.0.0.1.
- Ollama 0.40.24 (portátil): assinatura válida. Não foi usado nos testes da versão 1.3.0.

## 6. Testes desta revisão

- PASSOU: pareamento e descoberta no lado do Mac, 10 de 10, em navegador com um Ally falso. Inclui sorteio trocado por um intermediário e Ally sem identidade visível.
- PASSOU: tarefas e inteligência da Astra, 53 de 53, em navegador com Ally e respostas de modelo falsos. Não mede a qualidade de um modelo real.
- PASSOU: compilação do Astral, Gravador, Cliente, Isolador e ClienteIsolado. O Astral mudou depois da revisão 3.1 em um ponto: não fecha se o Windows negar a leitura dos adaptadores de rede.
- PASSOU (1.3.0, no isolamento): 115 de segurança, 100 de pastas e comandos e a fase 1 com o Astral completo. Detalhes em `RELATORIO-TESTES.txt`.
- PASSOU (Eclipse 0.11.0, no navegador): 8 de compatibilidade com o Astral, 11 de sessão, 10 de pareamento e 53 da Astra.
- PENDENTE de autorização: fases 2 a 5, MacBook real, suspensão real e medição no Minecraft.
- Pacotes para o teste: `Eclipse-0.11.0-Mac.zip` e `Astral-1.3.0-Windows.zip`. Os de 0.10.0 e 1.2 foram mantidos só como cópia: **não use para parear**.

- 21/12/2026 00:00: encontrado o Astral aberto (build\isolado\Astral.exe, PID 33548, aberto 20/12 22:41 pelo Windows, nao pela Astra/Claude; sha256 BEC769E796974E3E13A4614A8A9591191556DCD176CC9BB99E01C5E5A40FFDFD; porta 8765). Fechado com autorizacao do usuario. Continua suspenso.

## 21/12/2026: Astral retomado em modo somente visualização
Astral 1.3.1 (sha256 2C41C843…F284A) compilado do código revisado; módulos de controle (work, file, image, ai) não carregados. Testes isolados sem falhas, nenhuma conexão além do localhost. Nada foi executado fora do isolamento. Defender e firewall ligados, sem exclusões.

## 21/12/2026: WebView2 SDK (autorizado pelo usuário)
Baixado de api.nuget.org: Microsoft.Web.WebView2 1.0.4370.26 (publicado 21/11/2026, autor Microsoft), em ferramentas\webview2-1.0.4370.26. SHA512 igual ao do catálogo do nuget.org; Core.dll, WinForms.dll e WebView2Loader.dll com assinatura válida da Microsoft Corporation; Defender sem detecção. Usa o runtime WebView2 já instalado no Windows (159.0.4402.72). Nada foi instalado no sistema.

## 21/12/2026 (tarde): downloads autorizados pelo usuário para Roblox, Godot e Image Studio
- Luau 0.749 (github.com/luau-lang, 04/12/2026) e Rojo 7.7.1 (github.com/rojo-rbx, 02/10/2026): SHA256 igual ao publicado no GitHub; executáveis sem assinatura (normal nesses projetos); Defender limpo. Portáteis em ferramentas\, nada instalado.
- Roblox Studio: instalador oficial (setup.rbxcdn.com), assinatura válida Roblox Corporation, Defender limpo. A instalação NÃO concluiu: o instalador falha com SslConnectFail ao baixar os pacotes (curl alcança o mesmo endereço). Nenhuma configuração de rede ou segurança foi alterada. Instalador fechado.
- Modelos de exportação Godot 4.8 (github.com/godotengine, 1,3 GB): SHA512 igual ao SHA512-SUMS.txt oficial. Só os 2 modelos Windows x86_64 foram extraídos para ferramentas\godot\editor_data (Godot em modo portátil, arquivo ._sc_); nada em AppData.
- ComfyUI portátil AMD v0.47.0 (github.com/comfyanonymous, 02/12/2026): SHA256 igual ao do GitHub; Defender limpo. Roda com --listen 127.0.0.1 --offline --disable-all-custom-nodes; conferido: só conexões locais (porta 8188).
- SDXL base 1.0 (huggingface.co/stabilityai, sd_xl_base_1.0_0.9vae, licença OpenRAIL++): SHA256 conferido com o publicado. O usuário escolheu SDXL em vez de FLUX compacto, para não instalar complemento.
- Scripts Luau: a Astra recusa executar/montar projetos que usem HttpService, loadstring, getfenv/setfenv, InsertService, MarketplaceService ou require(número).
## 21/12/2026 16:05 - Estúdio 2D: busca de puppets
- Conexões externas autorizadas pelo usuário: api.openverse.org, opengameart.org e os servidores de imagem indicados pelo Openverse (só HTTPS, redirecionamentos conferidos). Cada conexão fica em dados\registro.txt.
- Nada baixado é executado: imagens têm o tipo conferido pelos bytes; SVG com <!ENTITY> é recusado; scripts, eventos on*, foreignObject e links externos são removidos; SVG vira PNG antes de entrar no projeto.
- CSP do estúdio: connect-src ganhou só 'self' (o servidor local da Astra). Defender e firewall ligados; varredura do estudio-2d sem detecções.
- Backup: backup\estudio2d-antes-magia-20261221-1548.
