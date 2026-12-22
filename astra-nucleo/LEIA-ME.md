# Núcleo local da Astra (etapa 1, em teste)

JavaScript puro, sem dependências. `nucleo.js`, `forja.js` e `executor.js`, nesta ordem, criam `window.AstraNucleo`.
Não acessam rede nem arquivos por conta própria: recebem adaptadores.

## Adaptadores

- `fs.listar()` → `[{path, s, t}]` (caminho com `/`, tamanho, data de alteração)
- `fs.ler(path)` → texto
- `fs.escrever(path, texto, antes, motivo)` → `{id}`; `antes` é `null` em arquivo novo. Quem implementa confere conflito e guarda o original.
- `fs.compilar(sinal)` → log em texto (opcional)
- `modelo.modelos()`, `modelo.carregados()`, `modelo.soltar()`, `modelo.conversar(nome, mensagens, {schema, sinal, ctx, max})` → `{texto, entrada, saida, medido}`
- `recursos()` → `{ramLivre, vramLivre, gpu, jogo}` em bytes; `jogo` é verdadeiro com qualquer Java aberto

## Funções públicas

| Função | Faz | Usa IA |
|---|---|---|
| `new Indice()`, `.atualizar(fs)`, `.buscar(q)`, `.pacote(fs, q, {teto})` | Indexa por método e classe; devolve só os trechos relevantes | Não |
| `simbolosJava(texto)` | Classes e métodos com linhas; `ok` falso se as chaves não baterem | Não |
| `new Memoria(json)`: `lembrar`, `recordar`, `achar`, `guardar`, `falhou` | Decisões, respostas reaproveitadas e falhas | Não |
| `new Economia(json)`: `anotar`, `pode`, `resumo` | Contagem e limites de tokens | Não |
| `Roteador.decidir(tarefa, {modelos, rec, falhas})` | Especialista, modelo e local de execução | Não |
| `Forja.analisarLog(txt, {pacote})`, `Forja.resumirLog(r)` | Gradle, javac, exceções, mixin, dependências | Não |
| `Forja.conferir(fs)` | mods.toml, JSON, pacotes, modelos, texturas, traduções, mixins | Não |
| `Forja.desempenho(fontes)`, `Forja.seguranca(fontes)` | Indícios por padrão de código, não provas | Não |
| `Forja.novoProjeto({...})`, `Forja.novoItem(fs, {...})` | Arquivos prontos | Não |
| `aplicarTrecho(texto, antigo, novo)`, `conferirMudanca(antes, novo, tarefa)` | Alteração pontual e erros típicos de modelo pequeno | Não |
| `pedidoCompacto({...}, teto)` | Texto para uma IA externa, sem segredos. Não envia | Não |
| `new Astra({fs, modelo, recursos, ...})`: `perguntar`, `executar`, `parar` | Ciclo completo com freios | Sim |
| `.autonomo(tarefa, {compilar, tentativas})` | Executa, revisa, compila e termina; se falhar, desfaz e tenta de novo | Sim, se precisar |
| `trocaDireta(tarefa, corpo)`, `linhasMudadas(mudancas)` | Troca "X em vez de Y" quando só há um Y; mostra as linhas mudadas | Não |

## Para ligar ao Eclipse

- Usar **uma só** contagem de tokens e **uma só** memória. Se o Eclipse já tiver as dele, passe objetos com os mesmos métodos em `economia` e `memoria`.
- `fs` pode ser feito sobre `eclipseWork.call('work.dir' | 'work.read')` e `act('work.change')`.
- O modelo que roda no Mac não compete com o jogo do Ally; nesse caso, `recursos()` deve descrever o Mac.

## Uso no Ally

- `servidor.ps1`: painel em `http://localhost:8737/`, só para este computador. O projeto original é só leitura; a Astra escreve em `dados\areas`.
- **Aplicar ao projeto real:** em "Cópia de trabalho", "Revisar e aplicar ao projeto" mostra as linhas que mudaram em cada arquivo. Só vão os arquivos que você marcar. Antes de gravar, cada original é guardado em `dados\aplicacoes`. A aplicação é recusada se o original mudou depois da cópia (por exemplo, por outra sessão). "Aplicações feitas" desfaz, da mais nova para a mais antiga.
- `Abrir Astra.cmd`: abre o painel e o modelo local.
- `ligar-modelo.ps1`: liga o Ollama já instalado, usando a GPU. Não abre com Java aberto.
- `testes.html`: testes do núcleo. `avaliar()` em `testes-modelo.js` mede o modelo real.

Compilar não prova que a mudança está certa: confira as linhas mudadas. Medições em `RESULTADOS-MODELOS.md`; plano em `PLANO-1.0.md`.

## App único (20/12/2026)
`Abrir Astra.cmd` (atalho **Astra** na pasta Astra da Área de Trabalho) abre o app em http://localhost:8737/:
- **Início**: projetos (SWEM Genetics, Jogo mínimo 3D, Pulseira Roxa) e criação de jogo novo a partir de `jogos3d\modelo-godot` (fica em `EclipseLink-src\projetos`).
- **Conversar**: Perguntar e Fazer com a IA local; Achar trechos sem IA. Fazer muda só a cópia.
- **Arquivos**: ler e editar a cópia (Ctrl+S salva; tudo vai para o histórico e pode ser desfeito).
- **Jogo (Godot)**: Jogar, Testar, Gerar modelos no Blender, Abrir no editor; sempre na cópia, com conferência dos scripts .gd/.py antes (bloqueia executar programas, rede e apagar arquivos).
- **Mod (Minecraft)**: conferir, lentidão, segurança, análise de log.
- **Alterações**: cópia, mudanças da Astra, revisar e aplicar, aplicações feitas, memória.
- **Estúdios**: Estúdio 2D (abre em /estudio-2d/); estúdio de imagens e vídeos ainda depende do MacBook.
- Testar ou gerar exige 3 GB livres: com o modelo de IA carregado, espere uns 2 minutos ou feche a IA.
- O painel antigo continua em /painel.html.

## Astra 1.0 (21/12/2026)
- Abrir: `Astra.exe` (atalho **Astra** na pasta Astra da Área de Trabalho). Janela própria; fechar a janela encerra servidor e IA local. `Instalar Astra.cmd` põe atalhos no Menu Iniciar e na Área de Trabalho; `Desinstalar Astra.cmd` tira.
- Abas: Início, Conversar, Arquivos, Minecraft Studio, Game Studio 3D (com Exportar para Roblox), Alterações, Animation Studio 2D, Image Studio, Video Studio, Central (as 6 abas antigas do Eclipse) e Configurações.
- Regerar: `montar-central.ps1` (Central a partir do Eclipse 0.11.0, sem pôneis) e `criar-exe.ps1` (ícone e Astra.exe, com o compilador do Windows).
- Comparação completa com as versões antigas: `COMPARACAO-VERSOES.md`.

## Usar no SWEM (21/12/2026)
1. Abrir `Astra.exe` (ou o atalho Astra). Escolher **SWEM Genetics**.
2. A cópia de trabalho já existe (`dados\areas\swemgenetics`, versão 0.13.1-alpha.1) e compila sem erros na Astra (51 s).
3. **Conversar**: *Achar trechos* (sem IA, mais econômico), *Perguntar* ou *Fazer* (muda só a cópia; com *Compilar para conferir* ela compila e corrige sozinha).
4. **Alterações › Revisar e aplicar**: só o que você marcar vai para o SWEM original, com backup e desfazer.
5. Não deixar o Minecraft aberto enquanto a IA ou a compilação trabalham (a Astra espera sozinha).

## Projetos, Melhorar a Astra e imagens (22/12/2026)
- **Início › Novo projeto**: agora também Mod Minecraft (Forge 1.20.1, do modelo `modelos\modelo-mod-forge`, compila offline) e Animação 2D.
- **Início › Gerenciar projetos**: Renomear, Duplicar (pastas de jogo/animação), Excluir (pede o nome exato; vai para `dados\lixeira`, recuperável em Lixeira; pastas fora de `projetos\`, como o SWEM, só saem da lista) e Importar pasta existente (não copia nem muda a original).
- **🛠 Melhorar a Astra**: cria o projeto "Melhorar a Astra" com cópia do código da interface e do núcleo. A IA pode mudar só .js/.html/.css/.md/.json da cópia (.ps1/.cs/.cmd nunca). **Alterações › 🧪 Testes da cópia** carrega o núcleo e a interface da cópia e roda testes.js (a bateria completa precisa do projeto de brinquedo "brinq"). Só depois: Revisar e aplicar (com backup e desfazer). Reabra a Astra para usar o que foi aplicado.
- **Conversar › 📎 Imagem**: a imagem (reduzida para 1024 px) vai só para a IA local de visão (gemma3:4b); nada sai do aparelho.
