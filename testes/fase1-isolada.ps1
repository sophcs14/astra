# Fase 1 isolada pelo Windows (AppContainer sem capacidades). Só usa 127.0.0.1. Não pede administrador, não toca no firewall nem no Defender.
# -Etapa sonda  : só confere o isolamento; o Astral não é aberto.
# -Etapa astral : repete a sonda e, só se ela passar, abre o Astral --teste dentro do isolamento por cerca de 1 minuto.
# -Etapa testes : repete a sonda e, só se ela passar, roda TesteSeguranca (autenticação, criptografia, permissões, emergência, suspensão) e WorkTest.
#                 Os testes podem abrir programas inofensivos, todos presos no mesmo isolamento. Imagens das janelas e vetores ficam em build\isolado.
# Parar: criar build\isolado\parar.txt, ou fechar esta janela (o Windows encerra tudo junto). Nesta fase a janela do Astral não aparece na sua tela.
param([switch]$Autorizado,[ValidateSet('sonda','astral','testes')][string]$Etapa='sonda')
$ErrorActionPreference='Stop'; if(-not $Autorizado){ throw 'Precisa da autorização do usuário: -Autorizado' }
$s=Split-Path $PSScriptRoot; $rev="$s\build\v130"; $dir="$s\build\isolado"
if(Test-Path "$dir\parar.txt"){ throw 'build\isolado\parar.txt existe: teste interrompido' }
if(Get-Process Astral -EA SilentlyContinue){ throw 'Já há um Astral aberto' }
if(Get-NetTCPConnection -LocalPort 8765 -State Listen -EA SilentlyContinue){ throw 'Porta 8765 em uso' }
foreach($l in (Get-Content "$rev\MANIFESTO.txt" -Encoding utf8 | Select-Object -Skip 1)){ $h,$n=$l -split '  ',2; if((Get-FileHash "$s\$n").Hash -ne $h){ throw "Mudou depois da revisão: $n" } }
New-Item -ItemType Directory -Force $dir | Out-Null; Copy-Item "$rev\ClienteIsolado.exe" $dir -Force; if($Etapa -eq 'astral'){ Copy-Item "$rev\Astral.exe" $dir -Force }; if($Etapa -eq 'testes'){ Copy-Item "$rev\TesteSeguranca.exe","$rev\WorkTest.exe","$rev\Lento.exe" $dir -Force }; $hash=@(if($Etapa -eq 'testes'){ 'TesteSeguranca.exe','WorkTest.exe' }else{ 'Astral.exe' }) | % { (Get-FileHash "$rev\$_").Hash }
$fic="$s\build\isolado-ficticio"; if(Test-Path $fic){ throw 'build\isolado-ficticio já existe: confira antes' }; New-Item -ItemType Directory $fic | Out-Null; 'FICTICIO: sem dados reais' | Out-File "$fic\ficticio.txt" -Encoding utf8; 'FICTICIO: sem dados reais' | Out-File "$dir\ficticio.txt" -Encoding utf8
$t0=Get-Date; $rep="$s\testes\fase1-$Etapa-$($t0.ToString('yyyyMMdd-HHmmss')).txt"; $tmp="$dir\isolador.txt"; $tcp=@{}; $udp=@{}; $filhos=@{}; $id=0; $vistas=0; $prox=$t0
$p=Start-Process "$rev\Isolador.exe" -ArgumentList (@("`"$dir`"",$Etapa)+$hash) -NoNewWindow -PassThru -RedirectStandardOutput $tmp; [void]$p.Handle
while(-not $p.WaitForExit(300)){
  if(-not $id -and "$(Get-Content $tmp -Raw -EA SilentlyContinue)" -match 'PID_ASTRAL (\d+)'){ $id=[int]$Matches[1] }
  if($Etapa -eq 'testes'){ $x=Get-Process TesteSeguranca -EA SilentlyContinue; if($x){ $id=$x.Id } }
  if((Get-Date) -gt $prox){ $prox=(Get-Date).AddSeconds(2); if(Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-Windows Defender/Operational';Id=1006,1015,1116,1117;StartTime=$t0} -EA SilentlyContinue){ 'alerta do Defender' | Out-File "$dir\parar.txt" } } # alerta: para tudo e nao roda de novo ate alguem conferir
  if($id){ $vistas++; Get-NetTCPConnection -OwningProcess $id -EA SilentlyContinue | % { $tcp["$($_.LocalAddress):$($_.LocalPort) $($_.State) $($_.RemoteAddress)"]=$_ }; Get-NetUDPEndpoint -OwningProcess $id -EA SilentlyContinue | % { $udp["$($_.LocalAddress):$($_.LocalPort)"]=1 }; Get-CimInstance Win32_Process -Filter "ParentProcessId=$id" | % { $filhos[$_.Name]=1 } }
}
$saida=@(Get-Content $tmp -Encoding utf8); Remove-Item $tmp -Confirm:$false
function Add-Result([string]$n,[bool]$ok,$x){ $script:saida+=$(if($ok){"PASSOU $n"}else{"FALHOU $n -> $x"}) }
if($id){
  Add-Result 'visto de fora: escuta em 127.0.0.1:8765' ([bool]($tcp.Values | ? { $_.State -eq 'Listen' -and $_.LocalAddress -eq '127.0.0.1' -and $_.LocalPort -eq 8765 })) "em $vistas observações"
  $soltas=@($tcp.Values | ? { $_.State -eq 'Bound' -and $_.RemoteAddress -in '0.0.0.0','::' }).Count; $saida+="Soquetes de cliente reservados, sem escuta nem conexão (estado Bound): $soltas"; $fora=@($tcp.Values | ? { $_.State -ne 'Bound' -or $_.RemoteAddress -notin '0.0.0.0','::' } | ? { $_.LocalAddress -notin '127.0.0.1','::1' -or $_.RemoteAddress -notin '127.0.0.1','::1','0.0.0.0','::' }); Add-Result 'visto de fora: nenhuma conexão além do localhost' ($fora.Count -eq 0 -and $vistas -gt 0) (($fora | % { "$($_.State) $($_.LocalAddress):$($_.LocalPort)>$($_.RemoteAddress)" }) -join ', ')
  Add-Result 'visto de fora: nenhuma porta UDP' ($udp.Count -eq 0) ($udp.Keys -join ', '); if($Etapa -eq 'astral'){ Add-Result 'visto de fora: nenhum programa filho' ($filhos.Count -eq 0) ($filhos.Keys -join ', ') }
}
# limpeza: só os arquivos fictícios criados acima, pelo nome, e conferência das permissões em todos os itens da pasta do teste
foreach($f in "$dir\ficticio.txt","$fic\ficticio.txt","$fic\gravado.txt"){ if(Test-Path $f){ Remove-Item $f -Confirm:$false } }; if(-not (Get-ChildItem $fic -Force)){ Remove-Item $fic -Confirm:$false }
Add-Result 'arquivos fictícios removidos' (-not (Test-Path $fic)) 'a pasta fictícia ainda tem itens'
$resto=@(@(Get-Item $dir)+@(Get-ChildItem $dir -Recurse -Force) | ? { $_.GetAccessControl('Access').GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier]) | ? { $_.IdentityReference.Value -like 'S-1-15-2-*' -and $_.IdentityReference.Value.Length -gt 20 } })
Add-Result 'permissões temporárias removidas' ($resto.Count -eq 0) (($resto | % Name) -join ', ')
Add-Result 'nada ficou aberto' (-not (Get-Process Astral,ClienteIsolado,TesteSeguranca,WorkTest,Lento -EA SilentlyContinue)) 'processo restante'
$d=@(Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-Windows Defender/Operational';Id=1006,1015,1116,1117,2050;StartTime=$t0} -EA SilentlyContinue); Add-Result 'Defender sem detecção' (@($d | ? Id -ne 2050).Count -eq 0) 'ver registros'; $saida+="Envios de amostra do Defender durante o teste: $(@($d | ? Id -eq 2050).Count)"
$falhas=@($saida | ? { $_ -match '^(FALHOU|INTERROMPIDO)' }).Count; if($p.ExitCode -ne 0 -and -not $falhas){ $falhas=1; $saida+="FALHOU o isolador terminou com código $($p.ExitCode)" }
$saida+="Falhas: $falhas"; $saida | Out-File $rep -Encoding utf8; $saida; "Relatório: $rep"
