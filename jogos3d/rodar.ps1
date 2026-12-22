param([ValidateSet('gerar','testar','jogar','editor','conferir','roblox','exportar')][string]$Acao='testar',[string]$Projeto)
# Acoes fixas de jogos 3D, chamadas pelo app da Astra ou a mao. Nao usa a rede.
#   gerar   : guarda os modelos atuais em <projeto>\backup\<data> e roda cada blender\*.py do projeto (sem janela), saida em modelos\
#   testar  : importa no Godot e roda o teste automatico do jogo (sem janela, com limite de tempo)
#   jogar   : abre o jogo em janela        editor : abre o projeto no editor do Godot
#   conferir: so a conferencia de seguranca dos scripts
#   roblox  : converte modelos\*.glb em exportar\roblox\*.fbx (Blender) para o Importador 3D do Roblox Studio
# Antes de rodar qualquer script (.gd ou .py), confere se ele usa recursos perigosos (executar programas, rede, apagar arquivos).
$ErrorActionPreference='Stop'
$EL=Split-Path $PSScriptRoot -Parent
if(-not $Projeto){ $Projeto=Join-Path $PSScriptRoot 'jogo-minimo' }
$Projeto=[IO.Path]::GetFullPath($Projeto); if(-not(Test-Path -LiteralPath "$Projeto\project.godot")){ "FALHOU: $Projeto nao e um projeto Godot (falta project.godot)"; exit 2 }
$blender=Join-Path $EL 'ferramentas\blender\blender-5.3.1-windows-x64\blender.exe'
$godot=Join-Path $EL 'ferramentas\godot\Godot_v4.8-stable_win64_console.exe'
$godotJ=Join-Path $EL 'ferramentas\godot\Godot_v4.8-stable_win64.exe'
foreach($x in $blender,$godot,$godotJ){ if(-not(Test-Path -LiteralPath $x)){ "FALHOU: nao encontrei $x"; exit 2 } }

$padPy='\b(subprocess|socket|urllib|requests|http\.client|ctypes|shutil|winreg|webbrowser)\b|os\.(system|popen|remove|unlink|rmdir|removedirs|startfile|exec\w*|spawn\w*|kill|chmod)\b|\b(eval|exec|compile|__import__)\s*\('
$padGd='OS\.(execute|execute_with_pipe|create_process|create_instance|shell_open|shell_show_in_file_manager|kill|move_to_trash)\b|\b(HTTPRequest|HTTPClient|StreamPeerTCP|StreamPeerTLS|TCPServer|UDPServer|PacketPeerUDP|WebSocketPeer|WebRTCPeerConnection|JavaScriptBridge|GDExtension)\b|DirAccess\.(remove|remove_absolute)|\.remove_absolute\(|FileAccess\.open\(\s*.(?!res://|user://)'
function Test-Scripts{
  $ruins=@()
  foreach($f in @(Get-ChildItem -LiteralPath $Projeto -Recurse -File -Include *.gd,*.py | Where-Object{ $_.Extension -in '.gd','.py' -and $_.FullName -notmatch '\\(\.godot|backup|exportar)\\' })){
    $t=[IO.File]::ReadAllText($f.FullName)
    $pad=$padGd; if($f.Extension -eq '.py'){ $pad=$padPy }
    foreach($m in [regex]::Matches($t,$pad)){ $n=($t.Substring(0,$m.Index) -split "`n").Count; $ruins+="$($f.FullName.Substring($Projeto.Length+1)):$n usa '$($m.Value)'" }
  }
  $ruins }
function Invoke-Prog([string]$exe,[string[]]$a,[int]$seg){
  $psi=New-Object Diagnostics.ProcessStartInfo $exe; $psi.Arguments=($a|ForEach-Object{ if($_ -match '[\s"]'){'"'+$_.Replace('"','\"')+'"'}else{$_} }) -join ' '
  $psi.UseShellExecute=$false; $psi.RedirectStandardOutput=$true; $psi.RedirectStandardError=$true; $psi.CreateNoWindow=$true
  $p=[Diagnostics.Process]::Start($psi); $o=$p.StandardOutput.ReadToEndAsync(); $e=$p.StandardError.ReadToEndAsync()
  if(-not $p.WaitForExit($seg*1000)){ & "$env:SystemRoot\System32\taskkill.exe" /PID $p.Id /T /F | Out-Null; "FALHOU: passou de $seg s e foi encerrado (o jogo tem teste automatico com -- --teste?)"; return -1 }
  ($o.Result+"`n"+$e.Result) -split "`r?`n" | Where-Object{ $_ -match 'ASTRA|ERROR|Error:|Traceback|Parse Error|SCRIPT ERROR' -and $_ -notmatch 'DeprecationWarning' }
  $p.ExitCode }

$ruins=@(Test-Scripts)
if($ruins.Count){ 'BLOQUEADO: estes scripts usam recursos que podem mexer fora do jogo (executar programas, rede ou apagar arquivos):'; $ruins; 'Nada foi executado. Revise esses trechos; se forem necessarios, rode a mao, fora da Astra.'; exit 3 }
if($Acao -eq 'conferir'){ 'Conferencia de seguranca: nenhum uso perigoso nos scripts .gd e .py.'; exit 0 }
$modelos=Join-Path $Projeto 'modelos'
switch($Acao){
 'gerar' { $sc=@(Get-ChildItem -LiteralPath (Join-Path $Projeto 'blender') -Filter *.py -ErrorAction SilentlyContinue); if(-not $sc.Count){ 'FALHOU: o projeto nao tem scripts em blender\*.py'; exit 1 }
   if(Test-Path $modelos){ $b=Join-Path $Projeto ('backup\modelos-'+(Get-Date -Format 'yyyyMMdd-HHmmss')); New-Item -ItemType Directory -Force $b|Out-Null; Copy-Item "$modelos\*.glb" $b -ErrorAction SilentlyContinue; "Modelos anteriores guardados em backup\$(Split-Path $b -Leaf)" }
   foreach($s in $sc){ $c=@(Invoke-Prog $blender @('--background','--factory-startup','--python',$s.FullName,'--',$modelos) 300); $c|Select-Object -SkipLast 1; if($c[-1] -ne 0){ "FALHOU: o Blender terminou com erro em $($s.Name)"; exit 1 } }
   $null=Invoke-Prog $godot @('--headless','--path',$Projeto,'--import') 180; 'Modelos gerados e importados. Use "Testar" para conferir o jogo.' }
 'testar' { $null=Invoke-Prog $godot @('--headless','--path',$Projeto,'--import') 180; $c=@(Invoke-Prog $godot @('--headless','--path',$Projeto,'--','--teste') 180); $c|Select-Object -SkipLast 1; if($c[-1] -ne 0){ 'FALHOU: veja as linhas acima'; exit 1 }; 'PASSOU: todos os testes do jogo' }
 'roblox' { $py=Join-Path $PSScriptRoot 'blender\exportar_roblox.py'; $out=Join-Path $Projeto 'exportar\roblox'; if(-not(Test-Path "$modelos\*.glb")){ 'FALHOU: o projeto nao tem modelos\*.glb; use Gerar antes'; exit 1 }
   $c=@(Invoke-Prog $blender @('--background','--factory-startup','--python',$py,'--',$modelos,$out) 300); $c|Select-Object -SkipLast 1; if($c[-1] -ne 0){ 'FALHOU: o Blender nao exportou'; exit 1 }
   Copy-Item "$modelos\*.glb" $out -Force; "PASSOU: arquivos em exportar\roblox (.fbx e .glb). No Roblox Studio: Avatar/Modelo > Importar 3D." }
 'exportar' { # Godot portatil (ferramentas\godot\._sc_): modelos em ferramentas\godot\editor_data\export_templates\4.8.stable
   $pre=Join-Path $Projeto 'export_presets.cfg'; if(-not(Test-Path -LiteralPath $pre)){ [IO.File]::WriteAllText($pre,"[preset.0]`n`nname=`"Windows Desktop`"`nplatform=`"Windows Desktop`"`nrunnable=true`ndedicated_server=false`ncustom_features=`"`"`nexport_filter=`"all_resources`"`ninclude_filter=`"`"`nexclude_filter=`"backup/*, exportar/*, blender/*`"`nexport_path=`"exportar/windows/jogo.exe`"`nencryption_include_filters=`"`"`nencryption_exclude_filters=`"`"`nencrypt_pck=false`nencrypt_directory=false`n`n[preset.0.options]`n`ncustom_template/debug=`"`"`ncustom_template/release=`"`"`ndebug/export_console_wrapper=0`nbinary_format/embed_pck=true`ntexture_format/s3tc_bptc=true`ntexture_format/etc2_astc=false`nbinary_format/architecture=`"x86_64`"`ncodesign/enable=false`napplication/modify_resources=false`n",(New-Object Text.UTF8Encoding($false))); 'Criei export_presets.cfg (Windows, um .exe so).' }
   $out=Join-Path $Projeto 'exportar\windows'; New-Item -ItemType Directory -Force $out | Out-Null; $exe=Join-Path $out 'jogo.exe'; Remove-Item -LiteralPath $exe -ErrorAction SilentlyContinue
   $null=Invoke-Prog $godot @('--headless','--path',$Projeto,'--import') 180; $c=@(Invoke-Prog $godot @('--headless','--path',$Projeto,'--export-release','Windows Desktop',$exe) 300); $c|Select-Object -SkipLast 1
   if(-not(Test-Path -LiteralPath $exe)){ 'FALHOU: o Godot nao gerou o .exe (faltam os modelos de exportacao em ferramentas\godot\editor_data?)'; exit 1 }
   "PASSOU: exportar\windows\jogo.exe ($([int]((Get-Item $exe).Length/1MB)) MB). Funciona em outro Windows sem instalar nada; o Windows pode avisar por nao ser assinado." }
 'jogar' { Start-Process -FilePath $godotJ -ArgumentList @('--path',"`"$Projeto`"") -WorkingDirectory $Projeto; 'Jogo aberto numa janela.' }
 'editor' { Start-Process -FilePath $godotJ -ArgumentList @('--editor','--path',"`"$Projeto`"") -WorkingDirectory $Projeto; 'Editor do Godot aberto. O que você salvar nele fica na cópia; leve ao projeto por "Revisar e aplicar".' }
}
