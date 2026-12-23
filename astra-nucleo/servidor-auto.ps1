# Ponte entre a interface da Astra e o motor de autonomia (Node). Este arquivo so repassa o pedido: toda a validacao, os limites e as
# protecoes ficam em autonomia\api.js e autonomia\autonomia.js, que a IA nao consegue alterar (nao entram em nenhuma copia de trabalho).
# Carregado pelo servidor.ps1 dentro de try/catch: se este arquivo falhar, o resto da Astra continua funcionando.
function Get-NodeAstra {
  $p="$EL\ferramentas\node\node.exe"; if(Test-Path -LiteralPath $p -PathType Leaf){ return $p }
  $g=Get-Command node.exe -ErrorAction SilentlyContinue; if($g){ return $g.Source }
  $null }
function Invoke-Auto($d){
  $nd=Get-NodeAstra; if(-not $nd){ Stop-Pedido 409 'Node.js nao encontrado. Rode preparar-node.ps1 (ele diz nome, origem e tamanho e pede sua autorizacao antes de baixar).' }
  $op=[string]$d.op; if($op -notmatch '^[a-z_]{3,24}$'){ Stop-Pedido 400 'operacao invalida' }
  $cli="$PSScriptRoot\autonomia\astra-auto.js"; if(-not(Test-Path -LiteralPath $cli -PathType Leaf)){ Stop-Pedido 409 'motor de autonomia ausente (pasta autonomia)' }
  $dir="$Dados\autonomia"; New-Item -ItemType Directory -Force $dir | Out-Null
  $tmp="$dir\entrada-$([guid]::NewGuid().ToString('N')).json"; [IO.File]::WriteAllText($tmp,(ConvertTo-Json -InputObject $d -Depth 6 -Compress),$u)
  try{
    $psi=New-Object Diagnostics.ProcessStartInfo; $psi.FileName=$nd; $psi.UseShellExecute=$false; $psi.CreateNoWindow=$true
    $psi.RedirectStandardOutput=$true; $psi.RedirectStandardError=$true; $psi.StandardOutputEncoding=[Text.Encoding]::UTF8; $psi.StandardErrorEncoding=[Text.Encoding]::UTF8
    $psi.Arguments=((@($cli,'api',$op,'--entrada',$tmp,'--dados',$Dados,'--projetos',$Projetos,'--ferramentas',"$EL\ferramentas")|ForEach-Object{ '"'+($_ -replace '"','')+'"' }) -join ' ')
    $pr=[Diagnostics.Process]::Start($psi); $te=$pr.StandardError.ReadToEndAsync(); $to=$pr.StandardOutput.ReadToEndAsync()
    if(-not $pr.WaitForExit(30000)){ try{$pr.Kill()}catch{}; Stop-Pedido 504 'o motor de autonomia demorou demais' }
    $o=$to.Result; $j=$null; try{ $j=$o|ConvertFrom-Json }catch{}
    if(-not $j){ Write-Registro "autonomia: resposta invalida: $($te.Result)"; Stop-Pedido 502 'o motor de autonomia nao respondeu direito (veja registro.txt)' }
    if(-not $j.ok){ Stop-Pedido 409 ([string]$j.erro) }
    return $o
  }finally{ Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue } }
