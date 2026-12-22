# Astra Estúdio 2D no Mac, iPad e celular

> Para usar o iPad/celular com **HTTPS, pareamento por PIN e aprovação no Mac, aparelhos revogáveis e salvar/continuar projetos entre aparelhos**, prefira o servidor completo em `astra-nucleo/node/` (veja o LEIA-ME de lá). Este `servir.js --lan` usa HTTP simples com token na URL (qualquer um na mesma rede que veja o endereço do Terminal pode entrar) e serve só o Estúdio 2D.

Servidor Node **sem dependências** (só o Node que você já tiver; nada é instalado). Tudo fica em `~/Downloads/astra-mac`.

## Mac
```
node mac-web/servir.js
```
Abra http://127.0.0.1:8738/ . Só este Mac enxerga.

## iPad e celular (mesmo Wi-Fi de casa)
```
node mac-web/servir.js --lan
```
O Terminal mostra endereços como `http://192.168.x.x:8738/?t=<token>`. Abra no iPad/celular **o endereço completo**: o token vira um cookie e só vale enquanto o Terminal estiver aberto. Só redes privadas (10.x, 172.16–31.x, 192.168.x) são aceitas; Ctrl+C encerra.
No Safari: Compartilhar → "Adicionar à Tela de Início" instala como app (o cache offline exige https ou localhost; por http na rede, o app abre normalmente mas sem modo offline).
Em telas pequenas o layout fica empilhado (ferramentas, palco, painel, linha do tempo); o palco aceita toque e pinça.

## O que o servidor faz
- Serve o `estudio-2d` (somente leitura; não entrega `.py`, `.md` nem arquivos ocultos).
- `/ollama/…`: proxy só para o Ollama **deste Mac** e só em `api/tags`, `api/generate`, `api/chat`, `api/version` — assim iPad/celular usam a IA local do Mac.
- `/api/ffdec/converter`: usa o FFDec instalado (ver `ffdec/LEIA-ME.md`) para abrir SWF antigo. Rejeita POST de outra origem.
- `/puppets-baixados/…`: seus `.fla/.png/.svg` de `~/Downloads/astra-mac/puppets-baixados/<personagem>/` aparecem na aba MLP (só leitura).

## Cache e progresso (todos os aparelhos)
A 1ª importação de uma puppet mostra a vista principal em segundos e carrega os outros ângulos em segundo plano, com barra de progresso. O resultado fica no cache do navegador (6 puppets); importar o mesmo arquivo de novo é instantâneo. Limpar: `__astraCacheLimpar()` no console.

## Testes
`python3 estudio-2d/teste-mobile.py` (servidor, proxy, FFDec simulado, layout de celular, PWA, validador do Ollama).
