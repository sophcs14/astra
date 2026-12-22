# Comparação de versões: Astra 1.0 (21/12/2026)

Fontes comparadas: Eclipse 0.8.0 → 0.11.0 (app do Mac, `build\Eclipse-*`), backups `_backup_eclipse_090`, `_backup_eclipse_0100`, `backup\antes-*`, painel antigo (`painel.html`, versões de 19/12 e 20/12) e o app atual (`app.html`).
O Eclipse 0.11.0 contém tudo das versões anteriores (cada build parte da anterior), então ele é a referência das funções antigas.

## Onde ficou cada função

| Função antiga | Onde está na 1.0 | Situação |
|---|---|---|
| Aba **Astra**: conversa, Chamar Eclipse (revisor), cronômetro, atalhos rápidos, memória, limpar/excluir conversa, ler em voz alta | Central › Astra | Restaurada. Chamar Eclipse com desenho de eclipse no lugar do pônei. Modelo "astra" (só existia no Mac) troca sozinho por um instalado (gemma3:4b) |
| Falar (microfone) | Central › Astra | **Suspenso** até autorização (microfone negado pelo servidor) |
| Aba **Monitor**: histórico de desempenho, travamentos, diagnóstico, análise da Astra, leitura da sessão, medir 1 minuto no Windows | Central › Monitor | Restaurada |
| Central ao vivo, compartilhar tela, conectar métricas, analisar imagem do jogo | Central › Monitor | **Suspenso** (transmissão; captura de tela negada pelo servidor) |
| Aba **Comparar**: laboratório de otimização, teste medido antes/depois, testes A/B | Central › Comparar | Restaurada |
| Aba **Distribuir**: dividir tarefas Ally/Mac/iPad, Xbox e Nintendo | Central › Distribuir | Restaurada |
| Aba **Projetos**: projetos, planejamento, arquivos, documentos, memória, versões, alterações, tarefa da Astra, SWEM, etapas do mod, pedido para o Claude, laboratório criativo, plano de publicação | Central › Projetos | Restaurada. "Gerar imagem" depende de provedor (ver Image Studio); "Enviar PNG ao Ally" suspenso |
| Aba **Dispositivos**: Eclipse Connect/Link, ver a tela do Ally, relatório, envio de arquivos | Central › Dispositivos | **Suspenso**: não procura nem conecta sozinho (antes varria a rede local ao abrir); conexões fora deste aparelho negadas pelo servidor |
| Painel: limites de tokens (pedido/dia/mês) e IA externa | Configurações | Restaurado (tinha ficado de fora do app de 20/12) |
| Painel: "Copiar pedido compacto" | Conversar | Restaurado (tinha ficado de fora) |
| Painel: RAM, memória de vídeo, modelos carregados | Configurações › Monitoramento | Restaurado com mais detalhe |
| Painel: achar, perguntar, executar na cópia, conferir, lentidão, segurança, log, cópia, histórico, revisar/aplicar, aplicações, memória | Conversar, Minecraft Studio, Alterações | Mantido |
| Jogos 3D (botões do painel) | Game Studio 3D | Mantido, por projeto; + exportação Roblox |
| Estúdio 2D | Animation Studio 2D (dentro do app) | Mantido; + expressões (feliz, triste, brava, surpresa, neutra) |
| Pôneis decorativos (arte inicial 2,4 MB e "Eclipse" 47 KB) | — | Removidos; Astra animada (orbe roxa) no lugar |

## Novo na 1.0
- `Astra.exe`: janela própria com ícone, sem abas nem barra de endereço (usa o Edge do Windows); abre e fecha servidor e IA local junto.
- Correção do ERR_CONNECTION_REFUSED: o servidor fechava 240 min depois de abrir, mesmo em uso; agora conta só tempo sem uso e, pelo Astra.exe, vive enquanto a janela existir.
- Game Studio 3D › Exportar para Roblox (.fbx e .glb em `exportar\roblox`).
- Image Studio e Video Studio: abas com a situação real (sem simular).

## Pendências (dependem de autorização, do Mac ou de validação)
1. `.dmg` do Mac: o servidor da Astra é PowerShell e não roda no Mac sem instalar algo; e o `.dmg` só pode ser gerado no próprio Mac.
2. Image Studio e Video Studio: motor e modelos locais a baixar e medir no Ally e no Mac.
3. Roblox: importação não testada (Roblox Studio não instalado).
4. Exportar jogo Godot como .exe: precisa dos modelos de exportação oficiais do Godot (download).
5. Astral, transmissão de tela, microfone, Eclipse Link: suspensos até a revisão e a sua autorização.
6. Pulseira Roxa: deixado para depois, como pedido.

## Situação em 21/12/2026 (Astra 1.0 utilizável)
Testado hoje: núcleo 88/88 (memória, cópias, aplicar/desfazer, autonomia simulada); autonomia com qwen2.5-coder:7b 5/5 tarefas certas; Game Studio 3D gerar + testar (0 falhas) + Roblox (4 modelos); Minecraft Studio compila o SWEM na cópia (código 0); Estúdio 2D 22/22; Astra.exe com serviço que volta sozinho.
Pendências reais: (1) Perguntar com IA local de 7B erra perguntas abertas sobre o SWEM (citou CoatPainter); use Achar trechos, que acha HorseGenetics.java; (2) Menu Iniciar: o usuário roda Instalar Astra.cmd; (3) janela usa o Edge do Windows em modo app (sem abas/endereço); trocar por WebView2 exige o SDK da Microsoft (autorização); (4) exportar .exe do Godot exige modelos de exportação oficiais (autorização); (5) importar no Roblox Studio não testado; (6) Mac preparado, não testado (precisa PowerShell 7); (7) adiados: vídeo com IA, Astral (fases 3-4), Pulseira Roxa.

21/12/2026: Astra.exe agora abre janela própria (WebView2), sem o Edge; o Edge em modo app fica só como reserva automática. Pendência (3) resolvida. Precisa das 3 DLLs do WebView2 ao lado do Astra.exe (o criar-exe.ps1 copia e confere a assinatura).

## 21/12/2026 (tarde): Roblox, exportação .exe e Image Studio
- Roblox Studio (novo tipo de projeto): modelo roblox\modelo-roblox (Rojo + Luau): mapa gerado por Mapa.luau, multiplayer por equipes em Regras.luau (servidor decide pontos), placar no cliente, 7 testes em testes\rodar.luau. Ações: Verificar (segurança + luau-analyze + testes), Montar .rbxlx (Rojo), Abrir no Studio. Autonomia: "compilar" = verificar; testado com a IA local: troca de valor sem IA, edição pela IA (3 equipes) e autocorreção de teste quebrado (PONTOS_MOEDA=2), todos passando.
- Correções na autonomia para arquivos não Java: ver por nome mostra o arquivo; troca direta de valores (Luau/GDScript); erro de verificação aponta arquivo e linha para a IA. Testes do núcleo 88/88; Estúdio 2D 22/22.
- Game Studio 3D: Exportar .exe (Windows) funcionando (jogo mínimo: 100 MB, 13 s; o .exe passou no teste automático). Conferência de segurança dos scripts passou a ignorar a pasta exportar.
- Image Studio: interface e motor ComfyUI (local, offline) prontos; o motor liga em ~1 min e usa a GPU. LIMITAÇÃO REAL: o SDXL (6,5 GB) esgota a RAM do Ally ao carregar (livre caiu de ~5 GB para ~0), mesmo com pesos em 8 bits; a geração foi interrompida pela proteção. Nenhuma imagem gerada. Saídas: modelo menor (SD 1.5 ou SDXL já convertido em fp8, novo download a autorizar) ou o MacBook.
- Pendências reais: Roblox Studio não instalou (instalador falha com SslConnectFail; curl alcança o servidor); Abrir no Studio e multiplayer no Studio não testados; Perguntar com o 7b continua impreciso; Mac não testado; adiados: Astral fases 3-4, vídeo com IA, Pulseira Roxa.
## 21/12/2026 (noite): Animation Studio 2D completo
- Novos: magia2d.js (Lumi e Estrela, pôneis/alicórnios ORIGINAIS; andar, correr, pular, voar, pousar, magia com aura no chifre, levitação, câmera com zoom/tremor/seguir, biblioteca, importação segura) e magia-ui.js (botões 🦄 📚 🧩 🌐 🎥).
- Testes: Estúdio 2D 43/43 (22 antigos + 21 novos), núcleo 88/88, Roblox 7/7 + montar, Godot conferir/gerar/testar/exportar ok.
- Teste real: Estrela anda, fala (boca segue o áudio), voa, pousa e usa magia num livro que levita; exportação MP4 1920x1080 com áudio (13,24 s, 318 quadros).
- Busca de puppets: Openverse + OpenGameArt pelo servidor (só HTTPS, só CC0/PD/CC BY/CC BY-SA/OGA-BY, 15 MB, tipo conferido, confirmação antes de baixar, crédito no projeto). SVG: eventos e scripts removidos antes de analisar.
- Limites: não há personagens nem estilo da Hasbro; formatos Spine/Moho/.fla não são lidos; giro das peças importadas é pela borda esquerda; busca no Openverse leva ~17 s.
- Trava de RAM do Image Studio voltou a 5 GB (eu tinha baixado para 4 GB). SDXL parado e preservado.

## 21/12/2026 (fim): importação de puppets existentes
- SVG: cada <g> vira parte; <g> dentro de <g> vira articulação; elemento 'pivo/pivot/joint' marca o giro; grupos boca_*, olho_*, expr_* viram variantes trocadas pela fala, piscar e expressões; chifre/horn recebe a aura. Traço original preservado (cada grupo vira PNG da mesma moldura).
- Vários PNGs (um por parte, mesma moldura): boca/olho/expr/chifre/orelha/crina presos à cabeça.
- Movimentos em puppet importado: partes com nome perna/leg/pata e asa/wing.
- Testes 2D 44/44; teste real com puppet de teste: 13 partes, 12 articuladas, 7 variantes; anda, fala, feliz, pisca, voa, pousa, magia.
- Pendente: FLA/SWF (formatos binários; precisaria de conversor externo, não instalado).

## 2026-12-21 Estúdio 2D: .fla (XFL) e imagem comum
- 🧩 importa .fla CS5+ sem Adobe Animate (fla2d.js): camadas viram partes, pontos de giro viram articulações, bocas, piscar e asas do autor viram variantes. Testado com a Twilight (jayabyte) e a Rarity (jordo76).
- Imagem comum (PNG ou JPG): tira o fundo liso e cria cabeça, corpo e pernas.
- Não suportados: .fla antigo (CS4 ou anterior) e .swf (avisa). Testes: 51/51.

## 2026-12-21T17:47:26 Final
- Imagem comum vira puppet com chifre/cabeca/corpo/pernas, olho com pupila (olhar), piscar, 4 expressoes de sobrancelha e 7 bocas; areas ocultas reconstruidas; editor manual de partes. Astral liberado so na LAN.

