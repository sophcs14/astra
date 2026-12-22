# Controle local da Astra (sem Astral, sem rede)

`powershell -NoProfile -ExecutionPolicy Bypass -File controle.ps1 <acao> ...` (ver lista no topo do script).
Dados, log de ações (`acoes.log`), miniaturas e backups ficam em `..\dados\controle`.

- **Autorização**: `autorizar -Apps godot,minecraft,roblox -Minutos 30 [-Entrada]`. Sem ela nada captura tela nem mexe em mouse/teclado. Expira sozinha.
- **Parada de emergência**: `parar` (ou criar o arquivo `dados\controle\PARAR`), ou Ctrl+Alt+Pause / Ctrl+Alt+End com o `vigia` ligado. Encerra só os programas que a Astra abriu, revoga a autorização e bloqueia tudo até `liberar`.
- **Tela**: captura só a janela do app autorizado e devolve números (brilho, % escuro, contraste, % de pixels mudados) e um veredito (tela preta, uniforme, congelada); a imagem não vai para IA nenhuma.
- **Integração direta primeiro**: Godot com `--print-fps` e `--quit-after` (erros de script em segundos), Roblox pela verificação Luau/Rojo, Minecraft pelo `latest.log`.
- **ciclo**: só aceita cópias (`dados\areas`, `teste` ou `copia` no caminho). Faz backup → testa → resume o log → chama o `-Corretor` → repete.

Validado em 21/12/2026 (cópias em `dados\areas\teste-controle`), resultados no relatório da sessão.

## 22/12/2026
- **Interface**: Astra › Controle autônomo (permissões, PARAR AGORA, Liberar, ao vivo a cada 2 s, saída e registro). "Parar tudo" também para o controle. Rotas `GET/POST /api/controle` no servidor (backup em `backup\astra-antes-controle-20261222-0016`).
- **visao**: IA local gemma3:4b lê a janela (JPEG 640 px, ~550 tokens locais, ~27 s). Não roda com Java aberto. Pode inventar menus: use como pista, não como prova.
- **corretor-ia.ps1** (`ciclo -Corretor ia`): qwen2.5-coder:7b recebe só ±20 linhas em volta do erro + nomes declarados (~25-30 s por tentativa, antes 292 s com o arquivo inteiro). Recusa recursos perigosos, cortes grandes e respostas que não mexem na linha do erro.
- **ciclo** no Godot: checagem rápida (`--quit-after`) → testes → joga a cópia (FPS, telas, log) → corrige → repete.
- **DPI**: `Nativo.cs` chama SetProcessDPIAware; sem isso a captura saía recortada e os cliques erravam em telas com escala.
- **abrir**: godot (cópia), minecraft (launcher), roblox (Studio).
