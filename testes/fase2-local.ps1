# Fase 2: pareamento dentro do próprio Ally, sem o MacBook. Só roda com -Autorizado.
# O Astral abre com --teste: só 127.0.0.1, sem tela, arquivos, comandos, imagens nem provedores. Não usa o isolamento da fase 1, porque a janela precisa aparecer.
# Parar: PARAR TUDO ou Ctrl+Alt+P no Astral, fechar a janela dele, ou criar build\fase2\parar.txt. Se esta janela for fechada, feche também a do Astral.
param([switch]$Autorizado,[switch]$SemRecusa) # -SemRecusa: pula o passo da recusa (já validado) e vai direto ao Permitir
$ErrorActionPreference='Stop'; if(-not $Autorizado){ throw 'Precisa da autorização do usuário: -Autorizado' }
$s=Split-Path $PSScriptRoot; $f2="$s\build\fase2"; $parar="$f2\parar.txt"
$pre=@(& "$PSScriptRoot\conferir-preparo.ps1"); $pre; if($pre[-1] -notlike 'PRONTO*'){ throw 'preparo incompleto' }
$ult=Get-ChildItem "$s\testes\fase1-astral-*.txt" | Sort-Object Name | Select-Object -Last 1; if(-not $ult -or -not(Select-String -LiteralPath $ult.FullName -Pattern '^Falhas: 0' -Quiet)){ throw 'a fase 1 precisa passar antes' }
$t0=Get-Date; $dir="$f2\$($t0.ToString('yyyyMMdd-HHmmss'))"; New-Item -ItemType Directory $dir | Out-Null; Copy-Item "$s\build\v130\Astral.exe","$f2\Cliente.exe" $dir
$rep="$PSScriptRoot\fase2-$($t0.ToString('yyyyMMdd-HHmmss')).txt"; $saida=New-Object Collections.Generic.List[string]; $fora=@{}; $filhos=@{}; $script:falhas=0
function Add-Result([string]$n,[bool]$ok,$x=''){ $l=$(if($ok){"PASSOU $n"}else{$script:falhas++;"FALHOU $n -> $x"}); $saida.Add($l); Write-Host $l }
function Watch-Astral{ # nada além deste aparelho; alerta do Defender ou parar.txt encerram
  foreach($c in @(Get-NetTCPConnection -OwningProcess $a.Id -ErrorAction SilentlyContinue)){ if($c.LocalAddress -notin '127.0.0.1','::1' -or $c.RemoteAddress -notin '127.0.0.1','::1','0.0.0.0','::'){ $fora["$($c.LocalAddress):$($c.LocalPort)>$($c.RemoteAddress)"]=1 } }
  foreach($c in @(Get-NetUDPEndpoint -OwningProcess $a.Id -ErrorAction SilentlyContinue)){ $fora["UDP $($c.LocalAddress):$($c.LocalPort)"]=1 }
  foreach($c in @(Get-CimInstance Win32_Process -Filter "ParentProcessId=$($a.Id)")){ $filhos[$c.Name]=1 }
  if(Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-Windows Defender/Operational';Id=1006,1015,1116,1117;StartTime=$t0} -ErrorAction SilentlyContinue){ 'alerta do Defender' | Out-File $parar; throw 'alerta do Defender: teste encerrado' }
  if($fora.Count){ throw "o Astral saiu do aparelho: $($fora.Keys -join ', ')" }; if(Test-Path $parar){ throw 'interrompido por parar.txt' } }
function Show-Palavras([string]$w){ # janelinha no topo da tela com as palavras do cliente, por 55 s (só exibe texto)
  $c="Add-Type -AssemblyName System.Windows.Forms; `$f=New-Object Windows.Forms.Form; `$f.Text='Fase 2: palavras do cliente'; `$f.TopMost=`$true; `$f.Width=520; `$f.Height=150; `$f.StartPosition='Manual'; `$f.Location=New-Object Drawing.Point(20,20); `$l=New-Object Windows.Forms.Label; `$l.Dock='Fill'; `$l.TextAlign='MiddleCenter'; `$l.Font=New-Object Drawing.Font('Segoe UI',18); `$l.Text=[IO.File]::ReadAllText('$dir\palavras.txt'); `$f.Controls.Add(`$l); `$t=New-Object Windows.Forms.Timer; `$t.Interval=55000; `$t.add_Tick({`$f.Close()}); `$t.Start(); [void]`$f.ShowDialog()"
  [IO.File]::WriteAllText("$dir\palavras.txt",$w,(New-Object Text.UTF8Encoding($true))); $script:janelas+=Start-Process powershell -ArgumentList '-NoProfile','-STA','-WindowStyle','Hidden','-Command',$c -PassThru }
$script:janelas=@()
function Invoke-Cliente([string]$args2,[int]$max){ $o="$dir\cliente.txt"; $p=Start-Process "$dir\Cliente.exe" -ArgumentList "`"$dir\cliente`" $args2" -NoNewWindow -PassThru -RedirectStandardOutput $o; $null=$p.Handle; $ini=Get-Date; $mostrou=$false
  try{ while(-not $p.WaitForExit(500)){ Watch-Astral; $x="$(Get-Content $o -Raw -Encoding utf8 -ErrorAction SilentlyContinue)"; if(-not $mostrou -and $x -match 'palavras: (.+)'){ $mostrou=$true; Write-Host "  Palavras do cliente: $($Matches[1].Trim())" -ForegroundColor Yellow; Show-Palavras $Matches[1].Trim() }; if($a.HasExited){ throw 'o Astral foi fechado' }; if(((Get-Date)-$ini).TotalSeconds -gt $max){ throw "o cliente passou de $max s" } } }finally{ if(-not $p.HasExited){ $p.Kill() } }
  @{codigo=$p.ExitCode;texto="$(Get-Content $o -Raw -Encoding utf8)";s=((Get-Date)-$ini).TotalSeconds} }
$a=Start-Process "$dir\Astral.exe" -ArgumentList '--teste' -WorkingDirectory $dir -PassThru; $null=$a.Handle
try{
  $fim=(Get-Date).AddSeconds(30); while(-not(Get-NetTCPConnection -OwningProcess $a.Id -State Listen -ErrorAction SilentlyContinue)){ if($a.HasExited -or (Get-Date) -gt $fim){ throw 'o Astral não abriu a porta em 30 s' }; Start-Sleep -Milliseconds 300 }; Watch-Astral
  if(-not $SemRecusa){ Write-Host '1 de 3: quando o Astral perguntar, toque em RECUSAR.'; $r=Invoke-Cliente 'parear' 100; Add-Result 'recusar impede o pareamento' ($r.codigo -ne 0 -and $r.texto -notmatch '(?m)^pareado') $r.texto }
  Write-Host '2 de 3: compare as três palavras nas duas janelas. Toque em PERMITIR só se forem iguais.'; $r=Invoke-Cliente 'parear' 100; Add-Result 'permitir completa o pareamento' ($r.codigo -eq 0 -and $r.texto -match '(?m)^pareado') $r.texto
  if($r.codigo -eq 0){
    $r=Invoke-Cliente 'metricas 10' 40; Add-Result 'métricas chegam ao cliente pareado' ($r.codigo -eq 0 -and $r.texto -match '(?m)^[1-9]\d* leituras') $r.texto
    Write-Host '3 de 3: toque em PARAR TUDO no Astral agora (há 60 segundos).'; $r=Invoke-Cliente 'metricas 60' 90; Add-Result 'PARAR TUDO corta a conexão' ($r.s -lt 58) "durou $([int]$r.s) s; $($r.texto)"
    $r=Invoke-Cliente 'metricas 3' 40; Add-Result 'depois de PARAR TUDO ninguém reconecta' ($r.codigo -ne 0) $r.texto }
}catch{ Add-Result 'teste completo' $false $_.Exception.Message }
finally{ # fecha só o Astral e as janelinhas que este roteiro abriu
  foreach($j in $script:janelas){ if(-not $j.HasExited){ $j.Kill() } }
  if(-not $a.HasExited){ $null=$a.CloseMainWindow(); if(-not $a.WaitForExit(10000)){ $a.Kill(); $null=$a.WaitForExit(5000) } } }
Add-Result 'nenhuma conexão além deste aparelho' ($fora.Count -eq 0) ($fora.Keys -join ', '); Add-Result 'nenhum programa filho' ($filhos.Count -eq 0) ($filhos.Keys -join ', ')
Add-Result 'nada ficou aberto' ($a.HasExited -and -not(Get-Process Cliente -ErrorAction SilentlyContinue))
Add-Result 'Defender sem detecção' (-not(Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-Windows Defender/Operational';Id=1006,1015,1116,1117;StartTime=$t0} -ErrorAction SilentlyContinue))
$saida.Add("Falhas: $script:falhas"); $saida | Out-File $rep -Encoding utf8; "Falhas: $script:falhas"; "Relatório: $rep"
