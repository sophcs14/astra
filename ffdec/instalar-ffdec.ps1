# Instala (com a sua confirmação a cada passo) o necessário para o Estúdio 2D no Ally/Windows:
#   1) Java (Eclipse Temurin JRE 21, via winget oficial)   2) Node.js LTS (via winget oficial; roda o servidor do Estúdio)   3) JPEXS FFDec (GitHub oficial, SHA-256 conferido)
# Tudo no seu usuário: nada de administrador, NENHUMA mudança em antivírus, Firewall ou Windows Defender. O servidor escuta só em 127.0.0.1 (não abre o Firewall).
# Uso:  powershell -ExecutionPolicy Bypass -File ffdec\instalar-ffdec.ps1        (acrescente -Sim para responder "sim" a tudo; você já autorizou no chat)
param([switch]$Sim,[switch]$SoFfmpeg)
$ErrorActionPreference='Stop'
$Dados=Join-Path $env:LOCALAPPDATA 'Astra'; $Ferr=Join-Path $Dados 'ferramentas'
function Pergunta($t){ if($Sim){ Write-Host "$t -> sim (-Sim)"; return $true }; $r=Read-Host "$t [s/N]"; return ($r -match '^(s|sim|y|yes)$') }
function Tem($c){ return [bool](Get-Command $c -ErrorAction SilentlyContinue) }

# 0) Só o conversor de áudio (ffmpeg), pedido pelo Diagnóstico do app: serve para o MP4 sair com AAC quando o navegador não codifica AAC.
if($SoFfmpeg){
  if(Tem 'ffmpeg'){ Write-Host "ffmpeg já instalado."; exit 0 }
  if(-not (Tem 'winget')){ Write-Host "winget não existe. Baixe o ffmpeg em https://www.gyan.dev/ffmpeg/builds/ e coloque em $Ferr\ffmpeg\<versao>\bin\ffmpeg.exe"; exit 8 }
  if(Pergunta "Instalar o ffmpeg (Gyan.FFmpeg, via winget oficial)? Só converte o áudio dos seus vídeos para AAC."){ winget install --id Gyan.FFmpeg -e --source winget --accept-package-agreements --accept-source-agreements; exit $LASTEXITCODE }
  Write-Host "Cancelado."; exit 0
}
Write-Host "== Estúdio 2D: instalação das dependências =="; Write-Host "Pasta de dados: $Dados"
# 1) Java
if(Tem 'java'){ Write-Host ("Java encontrado: "+((& java -version 2>&1)[0])) }
else{
  Write-Host "Java NÃO encontrado (o FFDec precisa)."
  if(-not (Tem 'winget')){ Write-Host "winget não existe. Instale o Java pelo site oficial https://adoptium.net e rode de novo."; exit 3 }
  if(Pergunta "Instalar Eclipse Temurin JRE 21 via winget (fonte oficial Adoptium)?"){ winget install --id EclipseAdoptium.Temurin.21.JRE -e --source winget --scope user --accept-package-agreements --accept-source-agreements; $env:Path=[Environment]::GetEnvironmentVariable('Path','User')+';'+[Environment]::GetEnvironmentVariable('Path','Machine') }
  else{ Write-Host "Sem Java não dá para continuar."; exit 3 }
}
# 2) Node.js
if(Tem 'node'){ Write-Host ("Node encontrado: "+(& node -v)) }
else{
  if(-not (Tem 'winget')){ Write-Host "Instale o Node.js LTS em https://nodejs.org e rode de novo."; exit 4 }
  if(Pergunta "Instalar Node.js LTS via winget (OpenJS, fonte oficial)? Ele roda o servidor local do Estúdio."){ winget install --id OpenJS.NodeJS.LTS -e --source winget --scope user --accept-package-agreements --accept-source-agreements; $env:Path=[Environment]::GetEnvironmentVariable('Path','User')+';'+[Environment]::GetEnvironmentVariable('Path','Machine') }
  else{ Write-Host "Sem Node o servidor do Estúdio com FFDec não roda (o Abrir Estudio.cmd antigo continua funcionando, sem FFDec)."; exit 4 }
}
# 3) FFDec
Write-Host "Consultando a última versão estável em github.com/jindrapetrik/jpexs-decompiler ..."
$rel=Invoke-RestMethod -Uri 'https://api.github.com/repos/jindrapetrik/jpexs-decompiler/releases/latest' -Headers @{'User-Agent'='astra-estudio'}
$ativo=$rel.assets | Where-Object { $_.name -match '^ffdec_[0-9.]+\.zip$' } | Select-Object -First 1
if(-not $ativo){ Write-Host "Não achei ffdec_*.zip na última versão; baixe manualmente da página oficial."; exit 5 }
$nome=[IO.Path]::GetFileNameWithoutExtension($ativo.name); $alvo=Join-Path $Ferr $nome
Write-Host "Versão: $nome`nArquivo: $($ativo.browser_download_url)`nDestino: $alvo"
if(Test-Path (Join-Path $alvo 'ffdec.jar')){ Write-Host "FFDec já instalado." }
elseif(Pergunta "Baixar e extrair o FFDec nessa pasta?"){
  New-Item -ItemType Directory -Force -Path $Ferr | Out-Null; $zip=Join-Path $Ferr ($nome+'.zip')
  Invoke-WebRequest -Uri $ativo.browser_download_url -OutFile $zip -UseBasicParsing
  $calc=(Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash.ToLower()
  if($ativo.digest -and $ativo.digest -like 'sha256:*'){ if($ativo.digest.Substring(7).ToLower() -ne $calc){ Remove-Item $zip -Force; Write-Host "SHA-256 NÃO confere com o publicado pelo GitHub. Arquivo descartado."; exit 6 }; Write-Host "SHA-256 confere com o publicado pelo GitHub: $calc" }
  else{ Write-Host "O GitHub não publicou o SHA-256. O arquivo tem: $calc"; if(-not (Pergunta "Conferiu com a página oficial e quer continuar?")){ Remove-Item $zip -Force; exit 6 } }
  Expand-Archive -LiteralPath $zip -DestinationPath $alvo -Force; Remove-Item $zip -Force
  if(-not (Test-Path (Join-Path $alvo 'ffdec.jar'))){ Remove-Item $alvo -Recurse -Force; Write-Host "ffdec.jar não está no pacote; removido."; exit 7 }
}else{ Write-Host "Cancelado."; exit 0 }
& java '-Djava.awt.headless=true' -jar (Join-Path $alvo 'ffdec.jar') -help *> $null
if($LASTEXITCODE -eq 0){ Write-Host "OK: o FFDec responde neste Java." } else { Write-Host "AVISO: o FFDec não respondeu; atualize o Java (Temurin LTS)." }
Write-Host "`nPronto. Abra o Estúdio com:  ffdec\Abrir Estudio Pro.cmd   (e depois confira a compatibilidade com seus SWF antigos em Estúdio Pro ▸ FFDec)."
