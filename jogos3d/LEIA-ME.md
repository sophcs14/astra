# Jogos 3D: Blender + Godot

- `blender\gerar_modelo.py`: o Blender cria um personagem por script, com a animação "Pulo", e exporta em glTF (.glb).
- `teste-godot`: projeto Godot 4.8 que importa o modelo. `main.tscn` confere a animação sem janela; `foto.tscn` renderiza a cena e salva `foto.png`.
- `testar.cmd`: refaz a cadeia inteira (Blender, depois Godot, depois a foto).
- Programas portáteis em `EclipseLink-src\ferramentas\blender` e `EclipseLink-src\ferramentas\godot`, versões oficiais com somas e assinaturas conferidas. Para remover, apague a pasta.

## Jogo mínimo (`jogo-minimo`)
- Pegar 8 moedas pulando entre 5 plataformas. WASD ou setas movem, Espaço pula, R recomeça, Esc sai; no controle, analógico esquerdo e botão A.
- Modelos feitos no Blender por `blender\gerar_jogo.py` (personagem, moeda, plataforma, árvore); o cenário e as regras estão em `main.gd`.
- Teste automático (`-- --teste`), com 13 conferências: chão, andar, pular, colisão com árvore, ficar em cima da plataforma, pegar moedas, vitória, recomeçar, cair do mapa e **cada pulo entre plataformas feito só pelo controle**.
- `rodar.ps1 -Acao gerar|testar|jogar|editor`: as mesmas ações dos botões "Jogos 3D" do painel da Astra. "gerar" guarda antes os modelos em `backup`.

Resultados em 20/12/2026 no Ally: 13 de 13 testes; 120 quadros/s com janela de 1280x720 na Radeon 890M. Os testes acharam e eu corrigi: plataformas longe demais para o pulo; moeda pega de novo ao recomeçar; e um erro do próprio teste, que contava 0 falhas apesar de haver erro.
Ainda não testado: jogar com as mãos (teclado ou controle do Ally) por uma pessoa.
