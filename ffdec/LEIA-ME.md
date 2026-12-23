# FFDec (JPEXS) na Astra — SWF/Flash antigo → FLA/XFL

**O que é:** JPEXS Free Flash Decompiler, código aberto (GPL-3.0), em Java. Fonte oficial: https://github.com/jindrapetrik/jpexs-decompiler (releases).
A Astra **não embute nem baixa nada sozinha**: você roda `instalar-ffdec.sh`, que pede autorização para cada passo.

## No Ally / Windows (autorizado pelo dono)
1. Dê dois cliques em `Instalar FFDec e dependencias.cmd` (ou `powershell -ExecutionPolicy Bypass -File ffdec\instalar-ffdec.ps1 -Sim`). Instala só no seu usuário, sem administrador: Java (Temurin JRE 21 e Node.js LTS via **winget** oficial, se faltarem) e o FFDec (GitHub oficial, SHA-256 conferido) em `%LOCALAPPDATA%\Astra\ferramentas`.
2. Abra com `Abrir Estudio Pro.cmd` (servidor só em 127.0.0.1: não abre o Firewall e não mexe em antivírus, Defender ou Firewall).
3. Para medir a compatibilidade com SWF antigos no Windows: `java -jar %LOCALAPPDATA%\Astra\ferramentas\ffdec_X\ffdec.jar -cli -format fla:cs6 -export fla saida arquivo.swf`, ou arraste o `.swf` no Estúdio.
O MacBook do seu pai **não** é tocado: qualquer instalação lá exige a autorização dele.

## Como usar (no Mac, em ~/Downloads/astra-mac)
1. `bash ffdec/instalar-ffdec.sh` — confere o Java (reaproveita o que existir; se faltar, **pergunta** antes de qualquer `brew install`), consulta a última versão estável pela API oficial do GitHub, mostra a versão e o destino, **pergunta**, baixa o `ffdec_X.zip`, confere o SHA-256 publicado pelo GitHub (se não houver, mostra o valor e pergunta) e extrai só em `ferramentas/ffdec_X`.
2. `bash ffdec/verificar-compat.sh [seus.swf]` — **mede a compatibilidade real**: gera SWFs de teste nas versões 4 a 10 (raw, zlib, lzma), converte para FLA (cs6) e confere o pacote. Passe seus SWFs antigos como argumento.
3. `bash ffdec/converter-swf.sh arquivo.swf [fla|xfl] [cs6|cs5|cs4|cs3|f8|mx2004|mx|f5|cc]`, ou simplesmente arraste o `.swf` na Astra aberta por `mac-web/servir.js`: se o leitor próprio não entender o SWF, ela usa o FFDec automaticamente.

## O que a documentação oficial confirma (lida em 22/12/2026)
- Linha de comando: `-cli -format fla:<versão> -export fla <pasta> <arquivo.swf>` (também `xfl`). Versões de FLA: f5, mx, mx2004, f8, cs3, cs4, cs5, cs5.5, cs6, cc.
- Exportação de FLA para **Flash 1 a 4** entrou na 26.2.0 (notas de versão).
- Plataformas: Windows, Linux e macOS (Java).

## O que NÃO está confirmado (por isso existe o `verificar-compat.sh`)
- **Versão mínima do Java:** a documentação que consegui ler não diz; o instalador testa o FFDec com o seu Java ao final.
- **Compatibilidade real com os seus SWF/FLA antigos:** não baixei o FFDec aqui (a rede da minha sessão bloqueia o github.com), então os números reais só saem no seu Mac.
- **FLA binário antigo (CS4 e anteriores, extensão .fla que não é zip):** o FFDec lê **SWF**, não FLA. Para esses arquivos use o `.swf` publicado junto; nenhuma ferramenta livre abre o FLA binário.

## Segurança
FFDec só lê o SWF e escreve arquivos. Os scripts ActionScript do arquivo não são executados (nem pela Astra, nem pelo servidor: sem shell, argumentos fixos, pasta temporária que é apagada no fim).
Desinstalar: apague `~/Downloads/astra-mac/ferramentas/ffdec_*`.

## Tudo pelo app (Ally) — sem comandos
1. Dê duplo clique em `Abrir Estudio Pro.cmd`. Se faltar o Node, ele chama o instalador sozinho; na 1ª vez abre direto o **🩺 Diagnóstico**.
2. No Diagnóstico, cada item ❌/⚠️ tem um botão: **Instalar Java + FFDec**, **Instalar conversor AAC (ffmpeg)**, **Criar essa animação no meu projeto** (teste do Ollama). Há um aviso de confirmação antes de instalar; antivírus, Firewall, projetos e backups não são tocados.
3. **Compatibilidade real**: coloque seus .swf/.fla/.zip em `%LOCALAPPDATA%\Astra\amostras` e rode o Diagnóstico: cada arquivo é lido (SWF antigo pelo FFDec se preciso) e o resultado aparece por arquivo. O seu projeto aberto não é alterado.
4. **FLA antigo (CS4 ou anterior)**: ao importar, o app mostra as alternativas: script JSFL para o Adobe Animate regravar como FLA novo, imagens PNG/JPEG embutidas em .zip, ou importar o SWF publicado.
5. **MP4**: H.264 sempre; áudio AAC nativo (Edge/Chrome do Windows) ou convertido pelo ffmpeg quando o navegador só gera Opus.
6. 💾 Salvar relatório grava o diagnóstico em `%LOCALAPPDATA%\Astra\relatorios` para mandar a mensagem exata de qualquer falha.

## Puppets de MLP para validar o conversor (amostras)
Coloque os arquivos na pasta `amostras` dentro da pasta de dados do Astra e rode **🩺 Diagnóstico › Compatibilidade real**: cada arquivo é convertido, comparado ao original e as articulações são testadas.
Fontes que o autor liberou para distribuição (baixe você mesmo e confira a licença na página; o Astra não baixa nada sozinho):
- Puppets do *Double Rainboom* (Rainbow Dash, Twilight, Pinkie Pie, Rarity, Applejack, Fluttershy): páginas dos autores no DeviantArt (FlamingoRich / DILeak / jordo76), publicados como livres para promover MLP (Rainbow Dash: by‑nc‑sa). São **FLA binário CS4**: o conversor extrai a mídia, mas para linha do tempo/formas abra no Animate e salve como `.xfl`/CS6+, ou publique o `.swf` com o mesmo nome (o app detecta o `.swf` irmão).
- *My Little Pony Flash resource kit* (drud14): puppets com ciclos de andar/correr; veja a licença na página.
