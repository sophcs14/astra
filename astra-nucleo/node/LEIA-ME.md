# Astra — servidor Node.js (Mac, iPhone, iPad)

Servidor multiplataforma da Astra, **sem dependências** (só Node 18+). A versão do Windows (`../servidor.ps1`) continua como está e não foi alterada.

## Abrir no Mac
```
bash astra-nucleo/node/iniciar-mac.sh        # abre http://127.0.0.1:8737/
node --test astra-nucleo/node/testes.mjs     # testes (usam pasta temporária)
```
Dados em `~/Library/Application Support/Astra` (`--dados` troca). Por padrão só atende **este computador** (`127.0.0.1`).

## iPhone e iPad (tudo começa DESLIGADO)
1. No Mac abra `http://127.0.0.1:8737/rede.html` (só abre no próprio Mac) e toque em **Ativar rede local** (30 min a 8 h; desliga sozinho).
2. No iPhone/iPad abra o endereço `https://…:8739/` mostrado no Mac. Na primeira vez baixe o certificado da Astra (`/ca.crt`), instale em *Ajustes › Perfil baixado* e ligue em *Geral › Sobre › Ajustes de Confiança de Certificado*. **Compare a impressão digital** do certificado com a mostrada no Mac. Sem isso o navegador avisa e o modo offline/app não funciona.
3. No Mac toque em **Abrir pareamento**; digite o PIN de 6 dígitos no aparelho. O Mac mostra o nome e um código de 4 dígitos: só toque em **Permitir** se o aparelho mostrar o mesmo código.
4. No Safari: *Compartilhar › Adicionar à Tela de Início* (a Astra vira app). O Estúdio 2D funciona **offline**; o app principal precisa do Mac.

## Segurança
- Rede **desligada** até você ativar; fecha sozinha. Sem internet: só aceita endereços de rede doméstica (192.168/10/172.16–31/169.254) e recusa o resto. Não mexe em firewall nem antivírus (se o macOS perguntar, a decisão é sua).
- HTTPS com autoridade local própria (`openssl` do sistema). Cada aparelho tem token próprio (só o hash fica no Mac), cookie `HttpOnly; Secure; SameSite=Strict` e chave de sessão própria. Revogue em `/rede.html`.
- PIN vale 2 min, 5 erros fecham o pareamento, 10 falhas bloqueiam o endereço por 10 min. Verificação de `Host` e `Origin`.
- Aparelhos pareados **não** podem: ligar/desligar a rede, parear outros, importar pastas do Mac, excluir/renomear/duplicar projetos, encerrar o servidor.
- A IA local (Ollama) é usada pelo Mac por caminhos fixos (`/ollama/api/chat|generate|tags|ps|show`).

## Continuar em outro aparelho
Estúdio 2D › **☁ Aparelhos**: salva o projeto no Mac e abre em outro aparelho. Salva sozinho a cada 15 s; se outro aparelho salvou antes, o seu trabalho vira **cópia** (nada é sobrescrito); as 15 últimas versões ficam guardadas; sem rede o salvamento espera numa fila.

## Toque e Apple Pencil (Estúdio 2D)
Pinça = zoom; dois dedos = mover; toque de 2 dedos = desfazer; 3 dedos = refazer; a Pencil desenha (pressão muda a espessura do pincel) e, com ela em uso, o dedo só navega. Botão **☝** ao lado do zoom troca o modo do dedo (auto/editar/navegar). Trackpad do Mac: pinça normal.

## O que ainda é só do Windows
Compilar mods (Gradle), Godot/Blender, ComfyUI (imagens/vídeo), controle autônomo de tela e a busca de puppets na internet respondem `501` aqui. Ainda **não foi testado em um iPhone/iPad reais**.
