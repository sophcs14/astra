# Comparação dos modelos locais (19/12/2026)

Mesmas 10 execuções (5 tarefas simples de Java, 2 vezes cada), em projeto de brinquedo, pelo `testes-modelo.js`. Sem Java aberto.

| | gemma3:4b | qwen2.5-coder:7b |
|---|---|---|
| Tarefas certas | 6 de 10 (duas rodadas, 6 nas duas) | 8 de 10 (uma rodada) |
| Tempo por tarefa | 11 a 26 s | 18 a 55 s |
| Sensor mais quente, máximo | 86,1 °C | 86,1 °C |
| Sensor mais quente, média | 77,2 °C | 78,3 °C |
| Menor RAM livre | 3.183 MB | 1.722 MB |

- O monitor não precisou parar nada. A parada automática em si ainda não foi testada.
- Os 2 erros do qwen são a mesma tarefa ("nunca ser menor que 5"): trocou o método sem ter visto o código atual e inventou o cálculo, dizendo que estava pronto.
- São tarefas pequenas: o resultado não prova que o modelo dá conta de um mod inteiro.

## Modelo baixado
`qwen2.5-coder:7b`, 4,68 GB, de ollama.com, em `ferramentas\modelos`. SHA-256 de todos os arquivos conferido. Licença Apache 2.0. O `gemma3:4b` foi mantido.

## Correções feitas na Astra
1. **Escolha do modelo:** a placa de vídeo só era reconhecida depois do primeiro uso, e a memória de vídeo do modelo aberto contava como perdida. Por isso o modelo novo nunca era escolhido. Corrigido antes da rodada do qwen, com teste automático.
2. **Trocar sem ver:** agora a troca é recusada, com o código atual na resposta, se o método não tiver sido mostrado antes. Feita depois da rodada de 8 de 10. Os 52 testes passaram, e um roteiro fixo confirmou só a mensagem de "já existe" com o código atual. A recusa da troca ainda não tem teste próprio.

## Rodada interrompida (19/12/2026, 09:22 a 09:26)
- O Ally entrou em suspensão às 09:25:07 e a ligação com a IA caiu na 3ª tarefa. A rodada **não conta**: 2 tarefas terminaram, mas a nota delas se perdeu, porque o avaliador só entrega tudo no fim.
- Na volta da suspensão, a RAM livre caiu para 586 MB e o monitor fechou a IA local, como previsto. A parada automática por RAM funcionou.
- O teste próprio da recusa foi criado: 53 de 53 passaram. A cópia de teste voltou ao original.
- Registro: `resultados-monitor-20261219-rodada2.csv`.

## Rodada após a correção 2 (19/12/2026, 09:56 a 10:03)
- `qwen2.5-coder:7b`: **9 de 10**, 20 a 76 s por tarefa, na bateria. A tarefa "nunca ser menor que 5", que falhava, passou nas 2 vezes.
- O erro: trocou o tipo do método de `int` para `void` e criou outro método. O texto final admitia que a tarefa não estava concluída.
- Temperatura máxima 68,1 °C. RAM livre: mediana 2.630 MB; uma leitura de 357 MB, durante uma suspensão curta (10:02:06 a 10:02:13).
- Correção 3: a Astra recusa mudança do tipo devolvido sem pedido. 54 de 54 testes passaram; efeito com o modelo real ainda **não** medido.
- São só 10 execuções por rodada: de 8 para 9 é indício, não prova. Registro: `resultados-monitor-20261219-rodada3.csv`.

## Tarefas no mod real, compilando (19/12/2026, qwen2.5-coder:7b)
Quatro tarefas na cópia do SWEM Genetics, uma execução cada, com leitura das mudanças linha a linha.

| Tarefa | Antes do foco | Depois do foco |
|---|---|---|
| Aumentar o preço em 10% com mais de 5 títulos | falhou, mexeu em outros métodos | certa, compilou |
| Criar `qualityLabel` e usar em `StudMarket` | falhou, criou na classe errada | pela metade: criou certo, não usou, pediu ajuda |
| Contar 2 pontos para o gene PRL | falhou | certa, compilou |
| Corrigir erro de compilação em `titles` | falhou, mexeu em outro método | não resolveu; nenhuma mudança ficou |

- Placar: 0 de 4 antes, **2 de 4** depois. Nos 2 casos sem sucesso, a Astra parou e avisou, sem dizer "concluído".
- As mesmas 10 tarefas simples, depois do foco: **10 de 10**, 21 a 48 s cada.
- Ajustei o foco olhando as falhas destas mesmas 4 tarefas: falta confirmar com tarefas novas.
- O texto final da IA pode dizer que "testou" sem ter testado. Vale o estado da Astra (`validada` = compilou), não o texto.

Mudanças na Astra: edita só as classes e métodos citados na tarefa e mostra o código inteiro deles; compila antes quando o pedido é corrigir a compilação; compila sozinha ao concluir; solta o modelo e espera a RAM voltar antes de compilar; repete o passo se a ligação com a IA cair; exige RAM livre também quando usa o vídeo. 60 de 60 testes automáticos. Registro: `resultados-monitor-20261219-swem.csv`.

Temperatura máxima 71,1 °C. RAM livre: três leituras abaixo de 1 GB (335, 76 e 877 MB), todas com o Ally em suspensão (10:42:54 a 10:44:17); o monitor não parou porque exige três seguidas.

## Tarefas novas no mod real (19/12/2026, 10:50 a 11:06, qwen2.5-coder:7b)
Seis tarefas escolhidas antes de ajustar a Astra, mais as duas que tinham falhado. Uma execução cada, compilando, mudanças lidas linha a linha.

| Tarefa | Resultado |
|---|---|
| Nova: trocar o fator de idade em `HorseValue` | certa |
| Nova: devolver três quartos em `Agenda.refund` | errada; parou e avisou |
| Nova: criar `lessonFee` e usar em `NpcNet` (dois arquivos) | certa |
| Nova: erro de compilação, importação que falta | certa, sem IA |
| Nova: erro de compilação, `;` que falta | certa, sem IA |
| Nova: erro de compilação, nome de variável errado | código certo e compilou, mas a Astra não percebeu e terminou como "sem avanço" |
| Antiga: `qualityLabel` (dois arquivos) | certa; as duas linhas em `StudMarket` estão nos lugares certos |
| Antiga: conversão de `long` para `int` | certa, sem IA |

- Placar nas novas: **4 de 6** concluídas (2 delas sem IA). Antigas: 2 de 2, mas a Astra foi ajustada com base nelas.
- Nas duas tarefas de dois arquivos, o texto final da IA disse que NÃO tinha concluído, embora o código estivesse certo. A revisão feita pela IA local também erra.
- Depois da medida: a Astra passou a recusar campos soltos junto do método e a parar quando a compilação pedida passa. 66 de 66 testes automáticos. Efeito com a IA real nas duas tarefas que falharam: **não medido**.
- Confirmação nas 10 tarefas simples: interrompida pela suspensão do Ally às 11:11:42, com 5 de 5 certas até ali.
- A repetição automática após suspensão não bastou: a rodada caiu com "Failed to fetch". Ela só cobre as chamadas à IA, não as chamadas ao servidor do painel, que podem ser a causa.
- Temperatura máxima 74,1 °C. RAM livre mínima 827 MB, logo após a suspensão. Registro: `resultados-monitor-20261219-swem2.csv`.

## Suspensão e resumo real (19/12/2026, 11:41 a 11:51, qwen2.5-coder:7b)
- O painel repete as chamadas ao servidor quando o Ally suspende e confere se uma gravação com resposta perdida já foi feita. Se o servidor não voltar, a tarefa fica em espera.
- O texto final agora começa pelas mudanças lidas do código; o texto da IA vem depois, marcado como comentário que pode errar.
- Testes automáticos: 72 de 72 (6 novos).
- Tarefas simples: **10 de 10**, 20 a 39 s cada, rodada completa.
- Tarefas do mod que tinham falhado: **0 de 2**. `Agenda.refund` e o nome de variável errado em `SiteEconomy` pararam sem mudar nada. Na rodada anterior, o código de `SiteEconomy` tinha saído certo; desta vez, não.
- Causa visível em `SiteEconomy`: a IA errou três vezes o nome ao pedir o código e não tentou a correção. Em `Agenda.refund`, escreveu métodos com outro nome.
- O Ally não suspendeu nesta rodada, então a retomada só foi provada com suspensão simulada.
- Temperatura máxima 73,1 °C; RAM livre mínima 2223 MB. Registro: `resultados-monitor-20261219-swem3.csv`.

## Método do erro e nomes certos (19/12/2026, 12:18 a 22:00, qwen2.5-coder:7b)
Seis tarefas novas, escolhidas antes de ver os resultados, uma execução cada, mudanças lidas linha a linha.

| Tarefa | Resultado |
|---|---|
| Regra: `LessonPlan.teacherBonus` | certa |
| Compilação: `Growth.signature` (`length()`) | certa |
| Compilação: `AuctionCore.playerBid` (falta `return`) | certa |
| Regra: `AuctionCore.increment` | código certo, mas a IA não concluiu nem compilou |
| Dois arquivos: `Gestation.stageBar` em `DnaSheet` | errada; 1ª vez perdida na suspensão; na 2ª, apagou 73 linhas do método longo |
| Compilação: `HerdRules.deny` (nome de variável errado) | **falso acerto**: a IA declarou `boolean ocupado = false`, compilou, e a regra do cavalo ocupado ficaria desligada |

- Placar: **3 de 6**. "Compilou" não prova que o código está certo.
- Travas criadas depois disso: recusar variável inventada, parâmetro novo não pedido e método longo que volta encurtado. O tempo suspenso não conta mais no limite. O servidor lê o log mesmo se outro processo ainda o usa. 77 de 77 testes automáticos.
- Repetição de `HerdRules`: a trava da variável funcionou, mas a IA tentou um parâmetro novo, que não compilou; a rodada caiu na suspensão. As travas de parâmetro e de método encurtado **não foram medidas com a IA real**.
- O Ally suspendeu às 12:25, 13:22 e 21:52. Às 21:54 a RAM livre caiu a 50 MB e o monitor fechou o Ollama, como previsto.

## Autonomia no SWEM 0.13.1 (19/12/2026, 23:35 a 00:02)

20 tarefas novas e pequenas, escolhidas antes de ver qualquer resultado, com compilação real e cada diferença lida por Claude: **17 certas (85%)**.
A Astra deu 19 como validadas; 2 dessas estavam erradas. A amostra é pequena: a taxa real pode ficar abaixo de 80%. Não vale para tarefas grandes.

| Tipo | Certas |
|---|---|
| Mudança de regra ou texto | 5 de 6 |
| Método novo em um arquivo | 4 de 4 |
| Método novo e uso em outro arquivo | 2 de 3 |
| Erro de compilação proposital | 6 de 7 |

Falhas:
- `Performance.rest`: a revisão da própria IA induziu a troca de `-` por `+`. Compilou e saiu com nota de dúvida.
- `Gestation.phaseText`: o texto "Fase:" ficou duplicado e outra mensagem foi mudada sem pedido. Compilou **sem** nota de dúvida.
- `ShowCore.points`: campo com nome errado (`t.weigth`) não corrigido; parou e avisou.

Duas das certas não usaram IA. Só uma precisou da segunda tentativa.
Temperatura: até 95,1 °C, principalmente durante a compilação (parada automática em 97 °C). Antes o máximo era 75,1 °C. RAM livre mínima: 2350 MB.
Testes automáticos: 82 de 82. Cópia igual ao original no fim.

## Correções e nova medição (20/12/2026)

Corrigido, com testes automáticos (88 de 88):
- Operador virado sem pedido (- por +, < por >) é recusado.
- Expressão trocada por método novo: só a expressão pedida muda, e texto repetido é recusado.
- Campo com nome errado em outro tipo é corrigido sem IA, pelo tipo que o compilador aponta; nome curto decide pelo início igual.
- "Validada" sem mudança real passa a contar como falha; desfazer a própria mudança não conta como avanço.
- Acento ou pontuação mexidos sem pedido em textos e comentários voltam ao original.
- Uma correção de compilação que reescreve o método inteiro é recusada.
- `ver` aceita classe aninhada. Java compila com 4 núcleos, com pausa de 15 s entre tarefas.

Tarefas inéditas no 0.13.1, escolhidas antes de ver resultados, cada diferença lida por Claude:

| Rodada | Versão | Certas |
|---|---|---|
| A, 24 tarefas (1 a 14) | antes das 3 últimas correções | 12 de 14 |
| A (15 a 24) | com 2 delas | 8 de 10 |
| B, 7 tarefas | final | 7 de 7 |
| **Total** | | **27 de 31 (87%)** |

Falhas: terminou sem mudar e disse "validada" (corrigido); mudou um texto sem pedido (corrigido); parou sem fazer `grandparents` (avisou); reescreveu `unlink` com o código de outro método e compilou (agora recusado).
Ressalvas: a versão final só passou pelas 7 tarefas da rodada B; amostra pequena, com tarefas pequenas e médias. Duas tarefas certas acrescentaram um comentário ou trocaram uma constante pelo número.
Temperatura: até 74,1 °C, na bateria. O Ally entrou em espera duas vezes com a tela apagada; numa delas, o monitor fechou o Ollama porque a RAM caiu.

## Retomar daqui
1. Medir de novo, com tarefas maiores (vários métodos, novas classes), com a tela ligada.
2. Recusar número que substitui uma constante existente; pedir que a constante seja alterada.
3. Ler `estado.json` e `eventos.jsonl` (só leitura) em `%APPDATA%\ModrinthApp\profiles\swem genetcs teste\logs\equine_legacy`, depois que o usuário abrir o jogo.
