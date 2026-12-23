# Prepara o Node.js PORTATIL (versao LTS suportada, fonte oficial nodejs.org) em ferramentas\node.
# Nao instala nada no Windows, nao mexe em antivirus/firewall/exclusoes. Pergunta antes de baixar.
# Uso:  powershell -ExecutionPolicy Bypass -File preparar-node.ps1          (pergunta)
#       powershell -ExecutionPolicy Bypass -File preparar-node.ps1 -Verificar   (so diz se ja existe)
param([switch]$Verificar,[switch]$Sim)
$ErrorActionPreference='Stop'
$EL=Split-Path $PSScriptRoot -Parent   # pasta do repositorio (a mesma que o servidor usa em $EL\ferramentas)
$destino=Join-Path $EL 'ferramentas\node'
$reg=Join-Path $PSScriptRoot 'dados\registro.txt'
function Reg($m){ try{ $d=Split-Path $reg; if(-not(Test-Path $d)){New-Item -ItemType Directory -Force $d|Out-Null}; Add-Content -Path $reg -Value ("{0} [node] {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'),$m) -Encoding UTF8 }catch{} }
function Versao($exe){ try{ (& $exe --version) 2>$null }catch{ $null } }

$local=Join-Path $destino 'node.exe'
if(Test-Path $local){ $v=Versao $local; Write-Host "Node portatil ja existe: $v ($local)"; Reg "ja existe $v"; exit 0 }
$noPath=Get-Command node.exe -ErrorAction SilentlyContinue
if($noPath){ $v=Versao $noPath.Source; $maj=[int](($v -replace '^v','').Split('.')[0]); if($maj -ge 22){ Write-Host "Node ja instalado no sistema: $v ($($noPath.Source)). Nada a baixar."; Reg "node do sistema $v"; exit 0 }else{ Write-Host "Node do sistema ($v) e antigo demais (so LTS suportada: 22 ou mais); vou preparar um portatil." } }
if($Verificar){ Write-Host 'Node NAO encontrado (nem portatil, nem no PATH).'; exit 2 }

[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12
$base='https://nodejs.org/dist'
Write-Host "Consultando a lista oficial: $base/index.json"
$idx=Invoke-RestMethod -Uri "$base/index.json" -UseBasicParsing
$lts=$idx | Where-Object { $_.lts -and ($_.files -contains 'win-x64-zip') } | Select-Object -First 1   # a lista vem da mais nova para a mais antiga
if(-not $lts){ throw 'Nao achei uma versao LTS com zip win-x64 na lista oficial.' }
$ver=$lts.version; $arq="node-$ver-win-x64.zip"; $url="$base/$ver/$arq"
$tam=$null; try{ $h=Invoke-WebRequest -Uri $url -Method Head -UseBasicParsing; $tam=[math]::Round([long]$h.Headers['Content-Length']/1MB,1) }catch{}
Write-Host ''
Write-Host "Vou baixar:   Node.js $ver (LTS '$($lts.lts)')"
Write-Host "Origem:       $url"
Write-Host "Tamanho:      cerca de $tam MB"
Write-Host "Destino:      $destino  (pasta portatil, sem instalador, sem administrador)"
Write-Host 'Verificacao:  SHA256 contra SHASUMS256.txt do mesmo site oficial'
if(-not $Sim){ $r=Read-Host 'Autoriza? (s/N)'; if($r -notmatch '^[sSyY]'){ Reg 'download NAO autorizado'; Write-Host 'Cancelado. Nada foi baixado.'; exit 1 } }

$tmp=Join-Path ([IO.Path]::GetTempPath()) ("astra-node-"+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force $tmp|Out-Null
try{
  Reg "baixando $url ($tam MB)"
  Invoke-WebRequest -Uri $url -OutFile (Join-Path $tmp $arq) -UseBasicParsing
  $sums=(Invoke-WebRequest -Uri "$base/$ver/SHASUMS256.txt" -UseBasicParsing).Content
  $linha=($sums -split "`n" | Where-Object { $_ -match [regex]::Escape($arq)+'\s*$' } | Select-Object -First 1)
  if(-not $linha){ throw 'SHASUMS256.txt nao lista este arquivo.' }
  $esperado=($linha.Trim() -split '\s+')[0].ToLower()
  $real=(Get-FileHash (Join-Path $tmp $arq) -Algorithm SHA256).Hash.ToLower()
  if($esperado -ne $real){ Reg "SHA256 DIFERENTE: descartado"; throw "SHA256 nao confere (esperado $esperado, obtido $real). Arquivo descartado." }
  Write-Host "SHA256 confere: $real"
  Expand-Archive -Path (Join-Path $tmp $arq) -DestinationPath $tmp -Force
  $pasta=Join-Path $tmp "node-$ver-win-x64"
  if(-not(Test-Path (Join-Path $pasta 'node.exe'))){ throw 'O zip nao trouxe node.exe.' }
  New-Item -ItemType Directory -Force (Split-Path $destino)|Out-Null
  if(Test-Path $destino){ Move-Item $destino ($destino+'.antigo-'+(Get-Date -Format 'yyyyMMddHHmmss')) }   # nunca apaga: guarda o anterior
  Move-Item $pasta $destino
  $v=Versao $local
  Write-Host "Pronto: Node $v em $destino"; Reg "instalado portatil $v (SHA256 ok)"
}finally{ Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue }
