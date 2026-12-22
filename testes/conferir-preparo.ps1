# Confere se está tudo pronto para o teste isolado do Astral. SÓ LEITURA: não executa, não altera e não compila nada.
$s=Split-Path $PSScriptRoot; $rev="$s\build\v130"; $f2="$s\build\fase2"; $mau=0
function Add-Item2([string]$n,[bool]$ok,[string]$x=''){ if($ok){"OK     $n"}else{$script:mau++;"FALTA  $n$(if($x){" -> $x"})"} }
$dif=@(); $itens=@(Get-Content "$rev\MANIFESTO.txt" -Encoding utf8 | Select-Object -Skip 1)
foreach($l in $itens){ $h,$n=$l -split '  ',2; if(-not(Test-Path -LiteralPath "$s\$n") -or (Get-FileHash -LiteralPath "$s\$n").Hash -ne $h){$dif+=$n} }
Add-Item2 "código e programas iguais aos revisados ($($itens.Count) itens)" ($itens.Count -gt 0 -and -not $dif.Count) ($dif -join ', ')
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z=[IO.Compression.ZipFile]::OpenRead("$s\pacotes\Astral-1.3.1-Windows.zip"); try{ $e=$z.Entries | Where-Object Name -eq 'Astral.exe'; $st=$e.Open(); $sha=[Security.Cryptography.SHA256]::Create(); $hp=[BitConverter]::ToString($sha.ComputeHash($st)).Replace('-',''); $st.Close() }finally{ $z.Dispose() }
Add-Item2 'o pacote traz o mesmo Astral.exe dos testes' ($hp -eq (Get-FileHash "$rev\Astral.exe").Hash)
$c2="$f2\MANIFESTO.txt"; $ok=Test-Path $c2; if($ok){ foreach($l in (Get-Content $c2 -Encoding utf8 | Select-Object -Skip 1)){ $h,$n=$l -split '  ',2; if((Get-FileHash -LiteralPath "$s\$n" -ErrorAction SilentlyContinue).Hash -ne $h){$ok=$false} } }
Add-Item2 'cliente da fase 2 compilado e sem alteração' $ok
Add-Item2 'nenhum Astral aberto' (-not(Get-Process Astral,Gravador -ErrorAction SilentlyContinue))
Add-Item2 'porta 8765 livre' (-not(Get-NetTCPConnection -LocalPort 8765 -State Listen -ErrorAction SilentlyContinue))
Add-Item2 'nenhuma parada pendente (parar.txt)' (-not(Test-Path "$s\build\isolado\parar.txt") -and -not(Test-Path "$f2\parar.txt"))
Add-Item2 'nenhuma sobra do teste anterior' (-not(Test-Path "$s\build\isolado-ficticio"))
$d=Get-MpComputerStatus -ErrorAction SilentlyContinue; Add-Item2 'Defender ligado, com proteção em tempo real' ([bool]$d.RealTimeProtectionEnabled)
Add-Item2 'firewall do Windows ligado nos três perfis' (@(Get-NetFirewallProfile -ErrorAction SilentlyContinue | Where-Object Enabled -eq 'True').Count -eq 3)
$det=@(Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-Windows Defender/Operational';Id=1006,1015,1116,1117;StartTime=(Get-Date).AddDays(-3)} -ErrorAction SilentlyContinue).Count; Add-Item2 'nenhuma detecção do Defender em 3 dias' ($det -eq 0) "$det"
if($mau){"NÃO COMECE: $mau item(ns) para resolver."}else{'PRONTO para começar, com a sua autorização.'}
