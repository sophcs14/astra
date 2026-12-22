param([Parameter(Position=0)][string]$Acao='status',
  [string[]]$Apps,[int]$Minutos=30,[switch]$Entrada,
  [string]$App,[string]$Projeto,[string]$Arquivo,[string]$Tipo='auto',
  [string]$Tecla,[string]$Texto,[int]$X,[int]$Y,[switch]$Direito,
  [int]$Segundos=15,[string]$Corretor,[int]$Tentativas=3,[switch]$EhCopia,[string]$Pergunta,[int]$Segurar=120)
# Controle local da Astra (sem Astral, sem rede). Acoes:
#  status | autorizar -Apps godot,minecraft,roblox [-Minutos 30] [-Entrada] | revogar
#  parar | liberar | vigia        (parada de emergencia: arquivo dados\controle\PARAR ou Ctrl+Alt+Pause / Ctrl+Alt+End)
#  janelas | tela -App godot      (captura SO a janela do app autorizado e resume em numeros, sem enviar imagem)
#  tecla -App godot -Tecla W | texto -App godot -Texto "oi" | clique -App godot -X 100 -Y 50 [-Direito]
#  metricas | log -Arquivo <log> [-Tipo godot|minecraft|roblox]
#  jogar-teste -Projeto <copia godot> [-Segundos 15]   (abre, mede FPS/CPU/GPU/RAM/temp, olha a tela, aperta tecla, fecha)
#  visao -App godot [-Pergunta ...]   (IA local gemma3:4b le a janela: tela, menus, objetos, erros visuais; so se o Ollama estiver ligado e sem Java aberto)
#  abrir -App godot|minecraft|roblox [-Projeto copia]
#  ciclo -Projeto <copia> [-Corretor script.ps1] [-Tentativas 3]   (backup, testa, analisa log, corrige, repete)
$ErrorActionPreference='Stop'
$EL=Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$D=Join-Path (Split-Path $PSScriptRoot -Parent) 'dados\controle'; New-Item -ItemType Directory -Force $D | Out-Null
$PARAR=Join-Path $D 'PARAR'; $AUT=Join-Path $D 'autorizacao.json'; $PIDS=Join-Path $D 'processos.txt'; $LOG=Join-Path $D 'acoes.log'
$U8=New-Object Text.UTF8Encoding($false)
$MAPA=@{ godot=@('Godot_v4.8-stable_win64','Godot_v4.8-stable_win64_console'); minecraft=@('javaw','Minecraft','MinecraftLauncher'); modrinth=@('Modrinth App'); roblox=@('RobloxStudioBeta') }
$GODOT=Join-Path $EL 'ferramentas\godot\Godot_v4.8-stable_win64.exe'

function Registrar([string]$m){ [IO.File]::AppendAllText($LOG,"$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') [$Acao] $m`r`n",$U8) }
function Sair([string]$m,[int]$c=1){ Registrar "RECUSADO/FALHOU: $m"; "FALHOU: $m"; exit $c }
function Nativo{ if(-not('AstraNativo' -as [type])){ Add-Type -Path (Join-Path $PSScriptRoot 'Nativo.cs') -ReferencedAssemblies System.Drawing } }
function Checar-Parada{ if(Test-Path $PARAR){ Sair 'parada de emergencia ativa (rode "liberar" quando quiser continuar)' 9 } }
function Autorizacao{ if(-not(Test-Path $AUT)){ return $null }; $a=[IO.File]::ReadAllText($AUT)|ConvertFrom-Json
  if([datetime]$a.ate -lt (Get-Date)){ return $null }; $a }
function Exigir([string]$app,[switch]$entrada){ Checar-Parada; $a=Autorizacao
  if(-not $a){ Sair 'sem autorizacao valida (o usuario precisa rodar "autorizar")' 8 }
  if(@($a.apps|ForEach-Object{$_}) -notcontains $app){ Sair "o app '$app' nao esta autorizado" 8 }
  if($entrada -and -not $a.entrada){ Sair 'mouse/teclado nao autorizados (autorizar com -Entrada)' 8 } }
function Janela([string]$app){ if(-not $MAPA.ContainsKey($app)){ Sair "app desconhecido: $app (use godot, minecraft ou roblox)" 2 }
  $p=@(Get-Process -Name $MAPA[$app] -ErrorAction SilentlyContinue | Where-Object{ $_.MainWindowHandle -ne 0 })
  if(-not $p.Count){ Sair "nenhuma janela de $app aberta" 3 }; $meus=@(); if(Test-Path $PIDS){ $meus=@([IO.File]::ReadAllLines($PIDS)) }
  $m=@($p|Where-Object{ $meus -contains "$($_.Id)" }); if($m.Count){ return $m[0] }; $p[0] }
function Guardar-Pid([int]$id){ [IO.File]::AppendAllText($PIDS,"$id`r`n",$U8) }
function Encerrar-Meus{ if(Test-Path $PIDS){ foreach($i in [IO.File]::ReadAllLines($PIDS)){ if($i -match '^\d+$' -and (Get-Process -Id $i -ErrorAction SilentlyContinue)){ & cmd.exe /c "taskkill /PID $i /T /F >nul 2>nul" } }; Remove-Item $PIDS -Force } }
function Metricas([int[]]$pids){
  $cpu=(Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -Filter "Name='_Total'").PercentProcessorTime
  $os=Get-CimInstance Win32_OperatingSystem; $livre=[int]($os.FreePhysicalMemory/1KB); $total=[int]($os.TotalVisibleMemorySize/1KB)
  $gpu=$null; try{ $g=@(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -ErrorAction Stop | Where-Object{ $_.Name -match 'engtype_3D' })
    $gpu=[math]::Min(100,[int](($g|Measure-Object UtilizationPercentage -Sum).Sum)) }catch{}
  $z=@(Get-CimInstance Win32_PerfFormattedData_Counters_ThermalZoneInformation -ErrorAction SilentlyContinue|ForEach-Object{[math]::Round($_.HighPrecisionTemperature/10-273.15,1)})
  $temp=($z|Measure-Object -Maximum).Maximum
  $ram=$null; if($pids){ $ram=[int]((Get-Process -Id $pids -ErrorAction SilentlyContinue|Measure-Object WorkingSet64 -Sum).Sum/1MB) }
  [pscustomobject]@{hora=(Get-Date -Format HH:mm:ss);cpu=$cpu;gpu3d=$gpu;ram_livre_mb=$livre;ram_total_mb=$total;temp_c=$temp;ram_jogo_mb=$ram} }
function Olhar($proc){ Nativo; $bmp=[AstraNativo]::Capturar($proc.MainWindowHandle); if(-not $bmp){ return $null }
  $sig=''; $v=[AstraNativo]::Analisar($bmp,[ref]$sig)
  $f=Join-Path $D ("tela-"+(Get-Date -Format 'HHmmss')+'.png'); $p=New-Object Drawing.Bitmap($bmp,[Drawing.Size]::new([math]::Min(320,$bmp.Width),[int]([math]::Min(320,$bmp.Width)*$bmp.Height/$bmp.Width))); $p.Save($f,[Drawing.Imaging.ImageFormat]::Png); $p.Dispose()
  $ant=Join-Path $D 'ultima-assinatura.txt'; $dif=$null
  if(Test-Path $ant){ $o=[IO.File]::ReadAllText($ant); if($o.Length -eq $sig.Length){ $s=0; for($i=0;$i -lt $sig.Length;$i++){ if([math]::Abs([int]$sig[$i]-[int]$o[$i]) -gt 3){$s++} }; $dif=[math]::Round(100.0*$s/$sig.Length,2) } }
  [IO.File]::WriteAllText($ant,$sig,$U8)
  $vered=if($v[1] -gt 97){'TELA PRETA'}elseif($v[2] -lt 2){'TELA UNIFORME (travada ou carregando?)'}elseif($dif -ne $null -and $dif -eq 0){'IGUAL AO QUADRO ANTERIOR (congelada?)'}else{'ok'}
  [pscustomobject]@{largura=$bmp.Width;altura=$bmp.Height;brilho=[math]::Round($v[0],1);pct_escuro=[math]::Round($v[1],1);contraste=[math]::Round($v[2],1);pct_pixels_mudaram=$dif;veredito=$vered;miniatura=$f} }
function Ver-IA($proc,[string]$perg){ Nativo
  if(@(Get-Process java,javaw -ErrorAction SilentlyContinue).Count){ Sair 'ha um Java aberto: a IA local nao roda junto com o Minecraft (RAM/temperatura); use "tela" (sem IA)' 7 }
  try{ $null=Invoke-RestMethod -Uri 'http://127.0.0.1:11434/api/tags' -TimeoutSec 3 }catch{ Sair 'o Ollama local nao esta ligado (ligar-modelo.ps1)' 7 }
  $bmp=$(if($Arquivo){ New-Object Drawing.Bitmap $Arquivo }else{ [AstraNativo]::Capturar($proc.MainWindowHandle) }); $w=[math]::Min(640,$bmp.Width); $p=New-Object Drawing.Bitmap($bmp,[Drawing.Size]::new($w,[int]($w*$bmp.Height/$bmp.Width)))
  $ms=New-Object IO.MemoryStream; $enc=[Drawing.Imaging.ImageCodecInfo]::GetImageEncoders()|Where-Object{ $_.MimeType -eq 'image/jpeg' }; $ep=New-Object Drawing.Imaging.EncoderParameters 1; $ep.Param[0]=New-Object Drawing.Imaging.EncoderParameter([Drawing.Imaging.Encoder]::Quality,[long]70)
  $p.Save($ms,$enc,$ep); $p.Dispose(); $b64=[Convert]::ToBase64String($ms.ToArray())
  $q='Voce ve a captura de um jogo ou editor. Responda SO em JSON com as chaves: "tela" (o que e: menu, jogo, editor, carregando, erro), "texto_visivel" (lista curta), "menus" (lista de botoes/menus visiveis), "objetos" (lista curta), "erros_visuais" (lista: textura faltando, tela preta, objeto flutuando, texto cortado, mensagem de erro; vazia se nada), "proxima_acao" (uma sugestao curta). Em portugues.'
  if($perg){ $q+=" Pergunta extra: $perg" }
  $corpo=@{model='gemma3:4b';stream=$false;format='json';keep_alive='2m';options=@{num_ctx=2048;temperature=0.1;num_predict=300};messages=@(@{role='user';content=$q;images=@($b64)})}|ConvertTo-Json -Depth 5 -Compress
  $t0=Get-Date; $r=Invoke-RestMethod -Uri 'http://127.0.0.1:11434/api/chat' -Method Post -Body ([Text.Encoding]::UTF8.GetBytes($corpo)) -ContentType 'application/json' -TimeoutSec 240
  [pscustomobject]@{segundos=[int]((Get-Date)-$t0).TotalSeconds;tokens_entrada=$r.prompt_eval_count;tokens_saida=$r.eval_count;resposta=$r.message.content} }
function Resumir-Log([string[]]$linhas,[string]$tipo){
  $pad=switch($tipo){ 'minecraft'{'[\[/](ERROR|FATAL)\]|Exception|Caused by|crash'} 'roblox'{'error|erro|warning|TypeError|SyntaxError'} 'mod'{'\.java:\d+: error:'} default{'ERROR|SCRIPT ERROR|Parse Error|Error:|FALHOU|Traceback'} }
  $e=@($linhas|Where-Object{ $_ -match $pad -and $_ -notmatch 'does not specify "minVersion"' })
  # Economia de tokens: agrupa por mod e tipo (troca caminhos e numeros por *), conta, e poe primeiro o que cita o mod do projeto.
  $g=@($e|ForEach-Object{ (($_ -replace '^\[\d\d:\d\d:\d\d\]\s*','' -replace '\[[\w -]+?-\d+/','[' -replace '\b([a-z0-9_]+):[\w/.-]+','$1:*' -replace '\d+','N').Trim()) }|Group-Object|Sort-Object @{e={ if($_.Name -match 'swemgenetics'){0}else{1} }},@{e='Count';Descending=$true})
  [pscustomobject]@{linhas=$linhas.Count;erros=$e.Count;erros_distintos=$g.Count;do_projeto=@($e|Where-Object{ $_ -match 'swemgenetics' }).Count;principais=@($g|Select-Object -First 8|ForEach-Object{ "$($_.Count)x $($_.Name.Substring(0,[math]::Min(160,$_.Name.Length)))" })} }
function Copia-Segura([string]$p){ $p=[IO.Path]::GetFullPath($p)
  if(-not $EhCopia -and $p -notmatch '\\dados\\areas\\|\\teste|\\copia'){ Sair "so trabalho em copias (pasta com dados\areas, teste ou copia no caminho, ou -EhCopia): $p" 4 }; $p }
function Vk([string]$t){ $n=@{ENTER=0x0D;ESC=0x1B;ESPACO=0x20;SPACE=0x20;TAB=0x09;ESQUERDA=0x25;CIMA=0x26;DIREITA=0x27;BAIXO=0x28;SHIFT=0x10;CTRL=0x11;F1=0x70;F3=0x72;F5=0x74}
  $u=$t.ToUpper(); if($n.ContainsKey($u)){ return [uint16]$n[$u] }; if($u.Length -eq 1){ return [uint16][char]$u }; Sair "tecla desconhecida: $t" 2 }
function Na-Frente($proc){ Nativo; if([AstraNativo]::DonoFrente() -ne $proc.Id){ [void][AstraNativo]::Frente($proc.MainWindowHandle) }
  if([AstraNativo]::DonoFrente() -ne $proc.Id){ Sair 'a janela autorizada nao ficou em primeiro plano; nada foi enviado' 5 } }

switch($Acao){
 'status' { $a=Autorizacao; [pscustomobject]@{parada=(Test-Path $PARAR);autorizados=$(if($a){($a.apps -join ',')}else{'nenhum'});entrada=$(if($a){$a.entrada}else{$false});ate=$(if($a){$a.ate}else{''});vigia=[bool](Get-Content (Join-Path $D 'vigia.pid') -ErrorAction SilentlyContinue | Where-Object{ Get-Process -Id $_ -ErrorAction SilentlyContinue })}|Format-List }
 'autorizar' { $ok=@($Apps|ForEach-Object{ $_ -split ',' }|ForEach-Object{ $_.Trim().ToLower() }|Where-Object{ $MAPA.ContainsKey($_) })
   if(-not $ok.Count){ Sair 'informe -Apps com godot, minecraft, modrinth e/ou roblox' 2 }
   $a=[ordered]@{apps=$ok;entrada=[bool]$Entrada;ate=(Get-Date).AddMinutes($Minutos).ToString('s')}; [IO.File]::WriteAllText($AUT,($a|ConvertTo-Json),$U8)
   Registrar "autorizado: $($ok -join ',') entrada=$([bool]$Entrada) ate $($a.ate)"; "Autorizado: $($ok -join ', ') ate $($a.ate). Mouse/teclado: $([bool]$Entrada)." }
 'revogar' { Remove-Item $AUT -ErrorAction SilentlyContinue; Registrar 'autorizacao revogada'; 'Autorizacao revogada.' }
 'parar' { [IO.File]::WriteAllText($PARAR,(Get-Date -Format s),$U8); Encerrar-Meus; Remove-Item $AUT -ErrorAction SilentlyContinue; Registrar 'PARADA DE EMERGENCIA'; 'PARADO: autorizacao revogada e programas abertos pela Astra encerrados.' }
 'liberar' { Remove-Item $PARAR -ErrorAction SilentlyContinue; Registrar 'parada liberada'; 'Parada liberada (a autorizacao precisa ser dada de novo).' }
 'vigia' { Nativo; [IO.File]::WriteAllText((Join-Path $D 'vigia.pid'),"$PID",$U8); Registrar "vigia ligado (pid $PID)"
   $r=[AstraNativo]::EsperarAtalho(); if($r -lt 0){ Sair 'nao consegui registrar Ctrl+Alt+Pause nem Ctrl+Alt+End (outro programa usa?)' 6 }
   [IO.File]::WriteAllText($PARAR,(Get-Date -Format s),$U8); Encerrar-Meus; Remove-Item $AUT -ErrorAction SilentlyContinue; Registrar 'PARADA DE EMERGENCIA pelo atalho'; 'PARADO pelo atalho.' }
 'janelas' { foreach($k in $MAPA.Keys){ Get-Process -Name $MAPA[$k] -ErrorAction SilentlyContinue | Where-Object{ $_.MainWindowHandle -ne 0 } | ForEach-Object{ [pscustomobject]@{app=$k;pid=$_.Id;titulo=$_.MainWindowTitle} } } }
 'tela' { Exigir $App; $p=Janela $App; $r=Olhar $p; Registrar "tela $App -> $($r.veredito)"; $r|Format-List }
 'tecla' { Exigir $App -entrada; $p=Janela $App; Na-Frente $p; Checar-Parada; $v=Vk $Tecla; [AstraNativo]::Tecla($v,$false); Start-Sleep -Milliseconds ([math]::Min(5000,$Segurar)); [AstraNativo]::Tecla($v,$true); Registrar "tecla $Tecla ($Segurar ms) em $App (pid $($p.Id))"; "Tecla $Tecla enviada a $App." }
 'texto' { Exigir $App -entrada; $p=Janela $App; Na-Frente $p; Checar-Parada; [AstraNativo]::Texto($Texto); Registrar "texto ($($Texto.Length) caracteres) em $App"; "Texto enviado a $App." }
 'clique' { Exigir $App -entrada; $p=Janela $App; Na-Frente $p; Checar-Parada; $r=New-Object AstraNativo+RECT; [void][AstraNativo]::GetWindowRect($p.MainWindowHandle,[ref]$r)
   if($X -lt 0 -or $Y -lt 0 -or $X -ge ($r.R-$r.L) -or $Y -ge ($r.B-$r.T)){ Sair 'o clique cairia fora da janela autorizada' 5 }
   [AstraNativo]::Clique($r.L+$X,$r.T+$Y,[bool]$Direito); Registrar "clique ($X,$Y) em $App"; "Clique em ($X,$Y) de $App." }
 'metricas' { $m=Metricas @(); [IO.File]::WriteAllText((Join-Path $D 'ao-vivo.json'),($m|ConvertTo-Json -Compress),$U8); $m | Format-List }
 'visao' { if($Arquivo){ Checar-Parada; $p=$null }else{ Exigir $App; $p=Janela $App }; $r=Ver-IA $p $Pergunta; Registrar "visao $App : $($r.segundos) s, $($r.tokens_entrada)+$($r.tokens_saida) tokens locais"; $r|Format-List }
 'abrir' { Exigir $App
   switch($App){
    'godot' { $P=Copia-Segura $Projeto; $pr=Start-Process -FilePath $GODOT -ArgumentList @('--path',"`"$P`"") -PassThru }
    'minecraft' { $id=(Get-StartApps|Where-Object{ $_.Name -match '^Minecraft Launcher$|^Minecraft$' }|Select-Object -First 1).AppID; if(-not $id){ Sair 'nao achei o Minecraft Launcher instalado' 3 }
      Start-Process "shell:AppsFolder\$id"; for($i=0;$i -lt 40 -and -not $pr;$i++){ Start-Sleep 1; $pr=@(Get-Process -Name $MAPA.minecraft -ErrorAction SilentlyContinue)[0] } }
    'roblox' { $st=Get-ChildItem "$env:LOCALAPPDATA\Roblox\Versions\*\RobloxStudioBeta.exe" -ErrorAction SilentlyContinue|Select-Object -First 1; if(-not $st){ Sair 'o Roblox Studio nao esta instalado neste aparelho' 3 }; $pr=Start-Process -FilePath $st.FullName -PassThru } }
   if($pr){ Guardar-Pid $pr.Id }; Registrar "abriu $App (pid $($pr.Id))"; "Aberto: $App (pid $($pr.Id))." }
 'log' { if(-not(Test-Path -LiteralPath $Arquivo)){ Sair "log nao encontrado: $Arquivo" 2 }
   if($Tipo -eq 'auto'){ $Tipo=if($Arquivo -match 'latest\.log|crash-reports|minecraft'){'minecraft'}elseif($Arquivo -match 'roblox|luau'){'roblox'}else{'godot'} }
   $r=Resumir-Log ([IO.File]::ReadAllLines($Arquivo)) $Tipo; Registrar "log $Arquivo : $($r.erros) erros"; $r|Format-List }
 'jogar-teste' { Exigir 'godot'; $P=Copia-Segura $Projeto
   $out=Join-Path $D 'godot-saida.txt'; $err=Join-Path $D 'godot-erros.txt'
   $proc=Start-Process -FilePath $GODOT -ArgumentList @('--path',"`"$P`"",'--print-fps','--resolution','960x540') -PassThru -RedirectStandardOutput $out -RedirectStandardError $err -WindowStyle Normal
   Guardar-Pid $proc.Id; Registrar "jogo aberto pid $($proc.Id): $P"; $am=@(); $telas=@(); $fim=(Get-Date).AddSeconds($Segundos); $tecla=$null
   try{ while((Get-Date) -lt $fim -and -not $proc.HasExited){ if(Test-Path $PARAR){ 'Parada de emergencia durante o teste.'; break }
       Start-Sleep -Seconds 2; $m=Metricas @($proc.Id); $am+=$m; $fl=@(Get-Content $out -ErrorAction SilentlyContinue|ForEach-Object{ if($_ -match 'FPS:\s*(\d+)'){[int]$Matches[1]} }); $m|Add-Member fps $(if($fl){$fl[-1]}); [IO.File]::WriteAllText((Join-Path $D 'ao-vivo.json'),($m|ConvertTo-Json -Compress),$U8); $proc.Refresh()
       if($proc.MainWindowHandle -ne 0 -and $telas.Count -lt 2 -and ((Get-Date) -gt $fim.AddSeconds(-$Segundos+5))){ try{ $o=Olhar $proc; if($o){ $telas+=$o } }catch{ $telas+='erro: '+$_.Exception.Message; Registrar "jogar-teste: falha ao olhar a tela: $($_.Exception.Message)" } }
       if($telas.Count -eq 1 -and -not $tecla -and -not $proc.HasExited -and (Autorizacao).entrada -and -not (Test-Path $PARAR)){ Nativo; if([AstraNativo]::DonoFrente() -ne $proc.Id){ [void][AstraNativo]::Frente($proc.MainWindowHandle) }; if([AstraNativo]::DonoFrente() -eq $proc.Id){ [AstraNativo]::Tecla(0x20,$false); Start-Sleep -Milliseconds 150; [AstraNativo]::Tecla(0x20,$true); $tecla='ESPACO'; Registrar "tecla ESPACO no jogo" }else{ [AstraNativo]::TeclaJanela($proc.MainWindowHandle,0x20,150); $tecla='ESPACO (pela fila da janela: o Windows nao deu o foco)'; Registrar 'jogar-teste: sem foco; ESPACO enviado pela fila da janela do jogo' } } }
   } finally { $saiu=$proc.HasExited; if(-not $saiu){ & "$env:SystemRoot\System32\taskkill.exe" /PID $proc.Id /T /F | Out-Null }; Start-Sleep -Milliseconds 500; if(Test-Path $PIDS){ [IO.File]::WriteAllLines($PIDS,[string[]]@([IO.File]::ReadAllLines($PIDS)|Where-Object{ $_ -ne "$($proc.Id)" }),$U8) } }
   $linhas=@(Get-Content $out,$err -ErrorAction SilentlyContinue); $fps=@($linhas|ForEach-Object{ if($_ -match 'FPS:\s*(\d+)'){ [int]$Matches[1] } })
   $lg=Resumir-Log $linhas 'godot'
   $r=[pscustomobject]@{fps_medio=$(if($fps){[int](($fps|Measure-Object -Average).Average)});fps_min=$(if($fps){($fps|Measure-Object -Minimum).Minimum});amostras_fps=$fps.Count
     cpu_max=($am|Measure-Object cpu -Maximum).Maximum;gpu3d_max=($am|Measure-Object gpu3d -Maximum).Maximum;ram_jogo_max_mb=($am|Measure-Object ram_jogo_mb -Maximum).Maximum
     temp_max_c=($am|Measure-Object temp_c -Maximum).Maximum;ram_livre_min_mb=($am|Measure-Object ram_livre_mb -Minimum).Minimum
     fechou_sozinho=$saiu;tecla=$tecla;telas=@($telas|ForEach-Object{ $_.veredito });erros_log=$lg.erros;principais=$lg.principais}
   $bug=@(); if($saiu){$bug+='o jogo fechou antes do tempo (travou?)'}; if($r.fps_min -ne $null -and $r.fps_min -lt 30){$bug+="FPS baixo ($($r.fps_min))"}; if($telas|Where-Object{ $_.veredito -ne 'ok' }){$bug+='problema visual: '+(($telas|Where-Object{ $_.veredito -ne 'ok' }).veredito -join ', ')}; if($lg.erros){$bug+="$($lg.erros) erros no log"}
   $r|Add-Member bugs $(if($bug){$bug -join '; '}else{'nenhum'}); Registrar "jogar-teste: fps $($r.fps_medio), bugs: $($r.bugs)"; $r|Format-List }
 'ciclo' { Checar-Parada; $P=Copia-Segura $Projeto; $bk=Join-Path $D ('backups\'+(Split-Path $P -Leaf)+'-'+(Get-Date -Format 'yyyyMMdd-HHmmss'))
   New-Item -ItemType Directory -Force $bk | Out-Null; & robocopy.exe $P $bk /E /XD .godot backup exportar build .gradle run /NFL /NDL /NJH /NJS /NP | Out-Null; Registrar "backup de $P em $bk"; "Backup: $bk"
   $tipoP=if(Test-Path "$P\project.godot"){'godot'}elseif(Test-Path "$P\default.project.json"){'roblox'}elseif(Test-Path "$P\build.gradle"){'mod'}else{Sair 'projeto nao reconhecido (Godot ou Roblox/Rojo)' 2}
   $scr=if($tipoP -eq 'godot'){Join-Path $EL 'jogos3d\rodar.ps1'}else{Join-Path $EL 'roblox\rodar.ps1'}
   for($t=1;$t -le $Tentativas;$t++){ Checar-Parada
     $saida=@(); if($tipoP -eq 'godot'){ $qo=Join-Path $D 'rapido-o.txt'; $qe=Join-Path $D 'rapido-e.txt'
       $q=Start-Process -FilePath ($GODOT -replace 'win64\.exe$','win64_console.exe') -ArgumentList @('--headless','--path',"`"$P`"",'--quit-after','120') -PassThru -NoNewWindow -RedirectStandardOutput $qo -RedirectStandardError $qe
       if(-not $q.WaitForExit(60000)){ & cmd.exe /c "taskkill /PID $($q.Id) /T /F >nul 2>nul" }
       $saida=@(Get-Content $qo,$qe -ErrorAction SilentlyContinue|Where-Object{ $_ -match 'SCRIPT ERROR|Parse Error|ERROR:|at: ' }) }
     if($tipoP -eq 'mod'){ $jdk=Get-ChildItem (Join-Path (Split-Path $EL -Parent) 'SWEMGenetics\tools') -Directory -Filter 'jdk-17*' -ErrorAction SilentlyContinue|Select-Object -First 1; if(-not $jdk){ Sair 'JDK 17 nao encontrado em SWEMGenetics\tools' 2 }
       $env:JAVA_HOME=$jdk.FullName; Push-Location $P; $saida=@(& cmd.exe /c "`"$P\gradlew.bat`" --offline --no-daemon --console=plain compileJava 2>&1"|ForEach-Object{"$_"}); $cod=$LASTEXITCODE; Pop-Location
       $saida=@($saida|Where-Object{ $_ -match '\.java:\d+: error:|^\s+(symbol|location):|BUILD|^\s*\^' }) }
     elseif($saida.Count){ $cod=1 } else {
     $saida=@(& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $scr -Acao $(if($tipoP -eq 'godot'){'testar'}else{'verificar'}) -Projeto $P 2>&1|ForEach-Object{"$_"}); $cod=$LASTEXITCODE }
     $lg=Resumir-Log $saida $tipoP; Registrar "ciclo tentativa $t : codigo $cod, $($lg.erros) erros"
     if($cod -eq 0 -and $tipoP -eq 'godot' -and (Autorizacao) -and (@((Autorizacao).apps) -contains 'godot')){ 'Testes passaram; jogando a copia para procurar bugs...'
       $jt=@(& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $PSCommandPath jogar-teste -Projeto $P -Segundos $Segundos -EhCopia 2>&1|ForEach-Object{"$_"}); $bl=($jt|Where-Object{ $_ -match '^bugs\s*:' }) -replace '^bugs\s*:\s*',''
       "  Jogo: $(($jt|Where-Object{ $_ -match '^fps_medio' }) -replace '\s+',' ') | bugs: $bl"
       if($bl -and $bl -ne 'nenhum'){ $cod=1; $saida=@(Get-Content (Join-Path $D 'godot-erros.txt'),(Join-Path $D 'godot-saida.txt') -ErrorAction SilentlyContinue|Where-Object{ $_ -match 'ERROR|at: ' }); if(-not $saida){ $saida=@("BUG ao jogar: $bl") } } }
     if($cod -eq 0){ if($script:olla){ Get-Process ollama -ErrorAction SilentlyContinue|Stop-Process; Stop-Process -Id $script:olla.Id -ErrorAction SilentlyContinue; Registrar 'ciclo: desligou o Ollama que ligou' }; "PASSOU na tentativa $t."; exit 0 }
     "Tentativa $t falhou ($($lg.erros) erros):"; $lg.principais|ForEach-Object{"  $_"}
     if($Corretor -eq 'ia'){ $Corretor=Join-Path $PSScriptRoot 'corretor-ia.ps1' }
     if(-not $Corretor){ 'Sem corretor indicado: parei aqui. O backup acima permite desfazer.'; exit 1 }
     $ef=Join-Path $D 'erros-atuais.txt'; [IO.File]::WriteAllLines($ef,[string[]]$saida,$U8)
     # IA desligada: liga o Ollama local (ligar-modelo.ps1, sem rede) e espera; se nao der, para em vez de repetir a mesma recusa.
     if($Corretor -like '*corretor-ia.ps1'){ $ok=$false; try{ $null=Invoke-RestMethod 'http://127.0.0.1:11434/api/tags' -TimeoutSec 3; $ok=$true }catch{}
       if(-not $ok -and -not @(Get-Process java,javaw -ErrorAction SilentlyContinue).Count){ "Ligando a IA local (Ollama) para corrigir..."; $script:olla=Start-Process powershell.exe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path (Split-Path $PSScriptRoot -Parent) 'ligar-modelo.ps1')`"" -WindowStyle Hidden -PassThru; Registrar "ciclo: ligou o Ollama (PID $($script:olla.Id))"
         for($i=0;$i -lt 40 -and -not $ok;$i++){ Start-Sleep 1; try{ $null=Invoke-RestMethod 'http://127.0.0.1:11434/api/tags' -TimeoutSec 2; $ok=$true }catch{} } } }
     & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $Corretor -Projeto $P -Erros $ef; $cc=$LASTEXITCODE; Registrar "corretor $Corretor rodou (codigo $cc)"
     if($cc -eq 7){ "O corretor recusou (veja acima); parei sem gastar as outras tentativas. Backup: $bk"; break } }
   if($script:olla){ Get-Process ollama -ErrorAction SilentlyContinue|Stop-Process; Stop-Process -Id $script:olla.Id -ErrorAction SilentlyContinue; Registrar 'ciclo: desligou o Ollama que ligou' }
   "FALHOU depois de $Tentativas tentativas. Para desfazer: copie de volta $bk"; exit 1 }
 default { Sair "acao desconhecida: $Acao" 2 }
}
