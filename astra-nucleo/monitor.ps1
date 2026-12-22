param([Parameter(Mandatory=$true)][string]$Saida,[int]$Minutos=30,[int]$LimiteC=97,[int]$RamMinMB=1000)
# Registra temperatura e RAM a cada 2 s durante os testes da IA local. So leitura, sem administrador.
# Se esquentar demais, faltar RAM ou um jogo abrir, encerra apenas o Ollama desta pasta do projeto.
$base=[IO.Path]::GetFullPath((Join-Path (Split-Path $PSScriptRoot -Parent) 'ferramentas\ollama')).TrimEnd('\')+'\'
$u=New-Object Text.UTF8Encoding($false); [IO.File]::WriteAllText($Saida,"hora;termica_max_c;zonas;ram_livre_mb;ollama_mb;java`r`n",$u)
$fim=(Get-Date).AddMinutes($Minutos); $quente=0; $seca=0
while((Get-Date) -lt $fim){
  $z=@(Get-CimInstance Win32_PerfFormattedData_Counters_ThermalZoneInformation -ErrorAction SilentlyContinue|ForEach-Object{[math]::Round($_.HighPrecisionTemperature/10-273.15,1)})
  $t=($z|Measure-Object -Maximum).Maximum; $r=[int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1KB)
  $o=@(Get-Process ollama*,llama* -ErrorAction SilentlyContinue|Where-Object{$_.Path -and $_.Path.StartsWith($base,[StringComparison]::OrdinalIgnoreCase)}); $m=[int](($o|Measure-Object WorkingSet64 -Sum).Sum/1MB); $j=@(Get-Process java,javaw -ErrorAction SilentlyContinue).Count
  [IO.File]::AppendAllText($Saida,"$(Get-Date -Format HH:mm:ss);$t;$($z -join ' ');$r;$m;$j`r`n",$u)
  if($t -ge $LimiteC){$quente++}else{$quente=0}; if($r -lt $RamMinMB){$seca++}else{$seca=0}
  $por=$(if($quente -ge 3){"temperatura em $t C"}elseif($seca -ge 3){"so $r MB de RAM livre"}elseif($j -and $m -gt 500){'um Java foi aberto com o modelo carregado'})
  if($por -and $o.Count){ $o|Stop-Process -Force -Confirm:$false -ErrorAction SilentlyContinue; [IO.File]::AppendAllText($Saida,"PARADA;$por`r`n",$u); "PARADA: $por"; return }
  Start-Sleep -Seconds 2 }
