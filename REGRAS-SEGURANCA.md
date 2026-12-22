# Regra permanente de segurança

Definida pelo usuário em 19/12/2026. Vale para este e todos os outros projetos.

- Nunca desativar o antivírus, firewall ou outras proteções do Windows.
- Nunca adicionar exclusões ao antivírus.
- Utilizar bibliotecas de fontes confiáveis e verificar a origem das dependências.
- Solicitar autorização antes de instalar novas dependências.
- Não acessar câmera, microfone, arquivos pessoais ou tela sem autorização.
- Permitir interromper imediatamente o monitoramento e a execução de comandos.
- Registrar ações, instalações e conexões externas.
- Preservar arquivos originais e backups.
- Não executar novamente os componentes suspensos até concluir a revisão e apresentar o resultado para autorização.

## Como os testes obedecem

- `teste-real\fila.ps1` e `teste-real\teste-real.ps1` só rodam com `-Autorizado`, que exige autorização do usuário para aquela execução.
- Criar o arquivo `teste-real\resultados\parar.txt` encerra os testes em andamento e impede novos.
