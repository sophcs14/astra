# Confere, sem executar, se o Astral compilado corresponde ao codigo-fonte. Recompila em uma pasta temporaria e compara byte a byte.
# Diferencas aceitas: data do cabecalho PE, identificador (MVID) e o nome interno que o compilador sorteia a cada compilacao.
param([string]$Exe="$PSScriptRoot\build\revisao\Astral.exe",[string]$Temp="$PSScriptRoot\build\conferencia",[switch]$Gravar)
$ErrorActionPreference='Stop'; $s=$PSScriptRoot; New-Item -ItemType Directory -Force $Temp | Out-Null
& "$s\build-astral.ps1" -Out "$Temp\Astral.exe" | Out-Null
$a=[IO.File]::ReadAllBytes($Exe); $b=[IO.File]::ReadAllBytes("$Temp\Astral.exe"); $l=[Text.Encoding]::GetEncoding(28591)
function Get-Normal([byte[]]$x){
  $pe=[BitConverter]::ToInt32($x,60); for($i=0;$i -lt 4;$i++){ $x[$pe+8+$i]=0 }
  $t=$l.GetString($x); $o=[StringComparison]::Ordinal; $raiz=$t.IndexOf('BSJB',$o); $h=$t.IndexOf("#GUID`0",$raiz,$o); if($raiz -lt 0 -or $h -lt 0){throw 'metadados nao encontrados'}
  if([BitConverter]::ToInt32($x,$h-4) -ne 16){throw 'tabela de identificadores inesperada'}
  $g=$raiz+[BitConverter]::ToInt32($x,$h-8); $t=$t.Remove($g,16).Insert($g,('0'*16))
  [regex]::Replace($t,'<PrivateImplementationDetails>\{[0-9A-Fa-f-]{36}\}','<PrivateImplementationDetails>{*}') }
$igual=(Get-Normal $a.Clone()) -ceq (Get-Normal $b.Clone()); Remove-Item "$Temp\Astral.exe"
"Executavel: $((Get-FileHash $Exe).Hash)"; "Corresponde ao codigo: $(if($igual){'SIM'}else{'NAO'})"
if($Gravar){ if(-not $igual){throw 'nao corresponde'}; @("Astral $(Get-Date -Format s)","$((Get-FileHash $Exe).Hash)  Astral.exe")+(Get-ChildItem "$s\astral\*.cs","$s\meter\eclipse-meter-forge-1.20.1.jar" | % { "$((Get-FileHash $_.FullName).Hash)  $($_.Name)" }) | Out-File "$(Split-Path $Exe)\MANIFESTO.txt" -Encoding utf8; 'MANIFESTO.txt gravado' }
