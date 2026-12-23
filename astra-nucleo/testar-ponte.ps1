# Teste rapido da ponte PowerShell -> motor de autonomia, SEM abrir o servidor nem a Astra. Mostra OK ou o erro exato.
# Uso: powershell -NoProfile -ExecutionPolicy Bypass -File testar-ponte.ps1
$ErrorActionPreference='Stop'
$EL=Split-Path $PSScriptRoot -Parent
$Dados="$env:TEMP\astra-teste-ponte"; $Projetos="$Dados\projetos.json"; New-Item -ItemType Directory -Force $Dados | Out-Null; '[]' | Set-Content -Path $Projetos -Encoding UTF8
$u=New-Object Text.UTF8Encoding($false)
function Write-Registro($m){ Write-Host "  [registro] $m" }
function Stop-Pedido($c,$m){ throw "HTTP $c : $m" }
$erros=0
try{ . "$PSScriptRoot\servidor-auto.ps1"; Write-Host 'OK  servidor-auto.ps1 carregou (sintaxe PowerShell valida)' }catch{ Write-Host "ERRO ao carregar servidor-auto.ps1: $($_.Exception.Message)"; exit 1 }
$n=Get-NodeAstra; if($n){ Write-Host "OK  Node encontrado: $n" }else{ Write-Host 'ERRO Node nao encontrado: rode preparar-node.ps1'; exit 1 }
foreach($t in @(@{op='estado'},@{op='memoria'},@{op='criar';projeto='inexistente';tipo='bug';objetivo='teste da ponte'})){
  try{ $r=Invoke-Auto ([pscustomobject]$t); $j=$r|ConvertFrom-Json; Write-Host "OK  op=$($t.op) respondeu ok=$($j.ok)" }
  catch{ if($t.op -eq 'criar' -and "$($_.Exception.Message)" -match 'HTTP 409'){ Write-Host "OK  op=criar foi recusada como esperado: $($_.Exception.Message)" }else{ Write-Host "ERRO op=$($t.op): $($_.Exception.Message)"; $erros++ } } }
Remove-Item -Recurse -Force $Dados -ErrorAction SilentlyContinue
if($erros){ Write-Host "FALHOU ($erros). Mande esta tela para o Claude."; exit 1 }else{ Write-Host 'PONTE OK.' }
