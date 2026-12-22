# Estúdio 2D

Animação 2D no estilo Flash, com bonecos articulados, linha do tempo e assistente opcional. Roda no navegador, no Mac e no Windows, sem instalar nada e sem internet.

## Abrir
- **Mac ou Windows:** abra `index.html` no Chrome ou no Safari. Se a página ficar em branco ao abrir direto do arquivo (alguns navegadores bloqueiam scripts locais), use o modo servidor.
- **Windows, modo servidor:** `Abrir Estudio.cmd` (só este computador, porta 8750).

## O que tem
- Palco com objetos: bonecos, retângulos, elipses, texto, imagens importadas e traços de pincel.
- Linha do tempo com quadros-chave e curvas (suave, linear, acelera, desacelera, segura). Arrastar chaves, abrir e remover espaço, papel vegetal, zoom.
- Bonecos: 14 partes. Arrastar mãos e pés usa cinemática inversa; as outras partes giram. Cada parte pode receber a sua imagem, que gira com o osso.
- Poses: guardar, aplicar, espelhar, copiar e colar entre quadros.
- Geradores (botões do assistente): andar, acenar, pular, piscar, mover, virar e falar. "Falar" mexe a boca pelo volume do áudio da cena.
- Assistente: entende frases em português sem IA. Se o Ollama estiver aberto no aparelho, a IA local pode sugerir comandos. Ela só escolhe entre as mesmas ações, e você vê a lista antes de aplicar.
- Várias cenas, desfazer e refazer (150 passos), salvar e abrir arquivo `.estudio2d.json`, salvamento automático a cada 15 s no navegador.
- Exportar vídeo (MP4 ou WebM, conforme o navegador), com áudio, uma cena ou todas. A gravação é em tempo real: 1 minuto de animação leva 1 minuto.
- Teste de desempenho: mede quantos bonecos animados o aparelho desenha por quadro.

## Testes
- `testes.html`: 20 testes do núcleo (curvas, chaves, esqueleto, cinemática inversa, geradores, comandos, arquivo).
- 20/12/2026, no Ally: 20 de 20. Testado também pela interface: posar por arraste, assistente, desfazer, pincel, salvar e abrir, exportar 2 s de MP4.
- Desempenho no Ally: 200 bonecos animados em 6,7 ms por quadro (o limite para 24 quadros/s é 41,7 ms). A medida é do envio dos desenhos; a placa de vídeo pode levar algo mais.
- **Ainda não testado:** no Mac; importação de imagem e de áudio pela janela de arquivos; abrir direto do arquivo (sem servidor); a IA local dentro do estúdio.

## Segurança
- A página não carrega nada da internet. A política de conteúdo só permite conexão com o próprio aparelho (Ollama em 127.0.0.1:11434).
- Arquivos abertos são conferidos: imagens e áudio só como dados embutidos, e o resto é descartado.

## Interface e edição (22/12/2026, estudio-layout.js)
- Palco centralizado e com zoom (− + Ajustar, ou Ctrl + roda); mover a tela com o botão do meio ou Espaço + arrastar. Ferramentas, painel lateral e linha do tempo rolam separados; testado em 1280×720 (Ally a 150%) e no tamanho do painel.
- Linha do tempo: puxador acima dela muda a altura (duplo clique volta ao padrão).
- Boneco › **Trocas**: escolha boca, olhos ou expressão por número a partir do quadro atual (chave em degrau; "automático" volta à fala/piscar). Ex.: Rarity .fla tem 16 bocas.
- Boneco › **Parte**: articulação X/Y, giro de repouso, comprimento, camada (▲/▼), esconder/mostrar e apagar só os movimentos dessa parte.
- Magia ✨, roteiro 📜 e cena 🎬 continuam iguais (efeitos editáveis por chave).

## Biblioteca de puppets (22/12/2026, biblioteca2d.js) — botão 🗂
- Pastas por personagem, categorias (puppets, bocas, olhos, expressões, cabeças, crinas, caudas, patas, asas, acessórios, fundos, objetos) e ângulos (frente, perfil, costas, três quartos), com miniaturas, pré-visualização e pesquisa.
- Guardar boneco (símbolo reutilizável em outros projetos), Guardar parte (com as filhas), Guardar desenho/imagem (Pincel), Importar arquivo (.fla, PNG, JPG, WEBP, SVG limpo).
- Usar ou arrastar para o palco. Parte: troca a parte selecionada mantendo articulação, pai, giro, camada e posição; boca/olho/expressão viram variantes escolhidas por chave (Boneco › Trocas).
- "+ Ângulo": junta outro ângulo ao boneco; troca por chave (Objeto › Ângulo). Máscara de camada como no Flash (Objeto › máscara).
- Puppets baixados: lê EclipseLink-src\puppets-baixados (uma pasta por personagem; ponha novos .fla lá ou use Nova pasta + Importar). Só a primeira vista do .fla entra sozinha.
- 🌐 Buscar imagem livre (dentro da Astra): Openverse/OpenGameArt com licença livre e crédito guardado. Fundos entram atrás, com profundidade.
- Renomear, mover, excluir para a lixeira, recuperar e apagar de vez; Exportar/Importar biblioteca (.json). A biblioteca fica no aparelho (IndexedDB de cada navegador/janela).
