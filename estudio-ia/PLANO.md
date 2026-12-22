# Estúdio de IA (imagens e vídeos locais no MacBook M3, 16 GB)

Situação em 20/12/2026: **não iniciado de fato.** Nada foi instalado nem baixado, e ainda não houve acesso ao Mac. Nenhuma capacidade abaixo foi testada; tudo depende das autorizações do fim.

## O que está pronto
- `sondar-mac.sh`: só lê o Mac (chip, memória, disco, temperatura, ferramentas já instaladas). Não instala nada, não usa a rede e não pede senha. Rodar no Terminal com `bash sondar-mac.sh`; gera `relatorio-mac.txt`.
- O Estúdio 2D (`../estudio-2d`) já roda no Mac pelo navegador, sem instalar nada. O botão "Teste de desempenho" mede o limite real ali.

## Proposta, a confirmar com o relatório do Mac
1. **Motor de geração local**: um programa conhecido e gratuito, que roda no chip da Apple sem créditos nem conta. Antes de baixar, confiro e informo origem, licença, tamanho e versão. Candidatos:
   - um app nativo para Mac (instalação simples);
   - ou o ComfyUI (código aberto, Python), mais flexível para automatizar.
2. **Modelos**: começar por um de imagem que caiba com folga em 16 GB de memória compartilhada. Personagens consistentes: imagem de referência e, depois, um ajuste leve (LoRA) treinado com os seus desenhos, se o motor escolhido permitir isso no Mac. Edição: preencher ou trocar regiões (inpainting) e imagem para imagem.
3. **Vídeo**: modelos de vídeo locais existem, mas em 16 GB devem ser curtos e lentos. Isso tem que ser **medido** no Mac antes de qualquer promessa. Caminho seguro para vídeos longos: gerar imagens dos personagens e animá-las no Estúdio 2D (partes do boneco com imagem própria).
4. **Interface separada**: uma página local como a do Estúdio 2D, falando só com o motor no próprio Mac, com biblioteca de personagens (referências e sementes guardadas) e fila de pedidos. Só vale construí-la depois de escolher o motor, para não simular o que não foi testado.

## Limites que precisam ser medidos no Mac
- Memória usada por modelo e resolução; tempo por imagem; tempo por segundo de vídeo.
- Temperatura e queda de velocidade em uso longo, com o Mac na tomada.
- O espaço em disco: modelos costumam ocupar vários GB cada.

## Autorizações necessárias (nada disso foi feito)
1. Acesso ao MacBook (rodar a sonda e ler o relatório).
2. Instalar o motor escolhido (com origem, licença e tamanho informados antes).
3. Baixar cada modelo, um de cada vez, com tamanho e licença informados antes.
4. Blender e Godot (frente 2): baixar e instalar, no Ally e/ou no Mac.
