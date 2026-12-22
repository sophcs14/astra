# Astra 1.0: plano e autorizações

Escopo definido pelo usuário em 19/12/2026. Nada aqui conta como pronto sem teste real.

| Frente | Situação em 20/12/2026 | Falta | Autorização necessária |
|---|---|---|---|
| 1. Autonomia no SWEM 0.13.1 | 27 de 31 tarefas inéditas (87%). Uso real: "Revisar e aplicar ao projeto" (20/12), testado num projeto falso | Medir tarefas maiores; primeiro uso real com o usuário | Cada aplicação é um clique do usuário |
| 2. Jogos 3D | Blender 5.3.1 e Godot 4.8 portáteis no Ally (20/12); cadeia Blender → glTF → Godot testada; jogo mínimo jogável (13/13 testes, 120 quadros/s) com botões no painel | Teste com uma pessoa jogando; jogo maior | Feita (download oficial autorizado) |
| 3. Animação 2D e puppets no MacBook | Estúdio 2D criado em `estudio-2d` (20/12): 20/20 testes; testado no Ally pela interface | Testar no Mac; uso real numa animação longa | Acesso ao MacBook |
| 4. Imagens e vídeos locais no MacBook | Só preparo: `estudio-ia\sondar-mac.sh` (só leitura) e `estudio-ia\PLANO.md` | Rodar a sonda no Mac, escolher motor e modelos | Acesso ao MacBook; depois, baixar cada modelo |
| 5. Astral, monitoramento e tarefas Ally/Mac | Suspenso. Fase 1 isolada aprovada em 19/12; fase 2 (no próprio Ally) preparada em 20/12, não executada | Seguir TESTE-COM-O-MACBOOK.txt com o usuário | Executar o Astral e o Eclipse (suspensos até o usuário liberar) |
| 6. Interface, Astra animada, instaladores | Painel funcional simples | Depende das frentes 1 e 5 | Ferramenta para gerar o instalador do Mac, se for preciso |

Ordem: 1, 5, 2, 3, 4, 6. A frente 5 vem cedo porque as do MacBook dependem dela.
Tamanho, origem e licença de cada download são conferidos e informados antes de instalar.

## 20/12/2026: app único
App em astra-nucleo\app.html/app.js sobre o mesmo servidor: projetos por tipo (mod/godot), criação de jogo, conversa, editor de arquivos, jogo por projeto, estúdios. Pulseira Roxa criado em projetos\pulseira-roxa. Testado: criar projeto, 13/13 no jogo pela cópia, editar/revisar/desfazer, Perguntar e Fazer com qwen2.5-coder:7b num jogo Godot (mudança exata, testada e desfeita), SWEM em leitura, Estúdio 2D servido, 88/88 do núcleo. Falta: ideia do Pulseira Roxa (DOCUMENTO.md), instalador, Mac.

## 21/12/2026: Astra 1.0 no Windows
Astra.exe (janela própria, ícone), Central com as 6 abas antigas sem pôneis (transmissão, microfone e Eclipse Link suspensos e bloqueados no servidor), limites de tokens e pedido compacto de volta, expressões no 2D (21/21 testes), exportação Roblox (4 FBX), ERR_CONNECTION_REFUSED corrigido. Pendente: .dmg do Mac, Image/Video Studio (instalação), validar Roblox, exportação Godot .exe. Ver COMPARACAO-VERSOES.md.

21/12/2026: geração de vídeo com IA suspensa pelo usuário. Prioridade: jogos, mods e aplicativos comerciais; uso real no SWEM.

21/12/2026: Estúdio 2D validado na interface (comandos, expressões, desfazer, IA local, exportar MP4; 21/21 testes). Astra.exe 1.0.0 com versão e ícone, 0 detecções. SWEM: cópia criada e compilada pela Astra (código 0, 51 s); busca sem IA achou HorseGenetics.java com 2,5 mil tokens em vez de 23 mil. Pronto para uso.

21/12/2026: corrigido 'localhost recusou a conexão' no Astra.exe. Causa: o Edge da janela (perfil dados\janela) ficava em segundo plano; ao reabrir, o Edge entregava a janela a esse processo e saía na hora, e o Astra.exe desligava o servidor. Agora o servidor só fecha quando o perfil (lockfile) deixa de estar em uso. Astra.exe sha256 644C946F…01DA, 0 detecções. Estúdio 2D: 21/21 e comandos ok no servidor do Astra.exe.

21/12/2026 (tarde): Estúdio 2D validado com animação real (ossos, chaves, curvas, camadas, imagem, imagem no osso, áudio, fala, salvar/abrir, exportar MP4). Corrigidos: fala fora de sincronia, boca fechando aos poucos, salvamento automático (agora 3 s e ao sair, recupera sozinho), Salvar desligava o automático, nome do arquivo sem acentos. Modo de toque (Ally). 22/22 testes. Astra.exe: maximiza em tela pequena, servidor volta sozinho se cair, instalador com pasta inexistente e entrada em Aplicativos instalados (HKCU), testes de instalar/desinstalar/abrir/reabrir/fechar ok. Mac: mac\ (janela nativa Swift, lançador, montar-mac.sh, .dmg), pacotes\Astra-1.0.0-Mac-para-montar.zip; NÃO testado em Mac; requer PowerShell 7 para macOS. Servidor com guardas $IsMacOS (Windows inalterado).
