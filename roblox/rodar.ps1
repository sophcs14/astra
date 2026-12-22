param([ValidateSet('conferir','verificar','montar','studio')][string]$Acao='verificar',[string]$Projeto='.')
# Acoes fixas de jogos Roblox, chamadas pelo app da Astra ou a mao. Nao usa a rede.
#   conferir : so a conferencia de seguranca dos scripts .luau
#   verificar: conferencia + luau-analyze (tipos e sintaxe) + testes\rodar.luau. Termina com BUILD SUCCESSFUL/FAILED
#              (mesmo formato do Gradle, para a autonomia da Astra se corrigir com base nos erros).
#   montar   : verificar + Rojo monta exportar\jogo.rbxlx
#   studio   : montar + abre o arquivo no Roblox Studio (teste multiplayer: Testar > Clientes e servidores)
$ErrorActionPreference='Stop'
$EL=Split-Path $PSScriptRoot -Parent
$Projeto=[IO.Path]::GetFullPath($Projeto); if(-not(Test-Path -LiteralPath "$Projeto\default.project.json")){ "FALHOU: $Projeto nao e um projeto Rojo (falta default.project.json)"; 'BUILD FAILED'; exit 2 }
$luau=Join-Path $EL 'ferramentas\luau-0.749\bin'; $rojo=Join-Path $EL 'ferramentas\rojo-v7.7.1\bin\rojo.exe'
foreach($x in "$luau\luau.exe","$luau\luau-analyze.exe",$rojo){ if(-not(Test-Path -LiteralPath $x)){ "FALHOU: nao encontrei $x"; 'BUILD FAILED'; exit 2 } }

# Recursos que mexem fora do jogo ou com dinheiro: a Astra nao executa; o usuario revisa e roda a mao no Studio.
$pad='\b(HttpService|loadstring|getfenv|setfenv|InsertService|MarketplaceService|HttpGet|HttpPost)\b|\brequire\s*\(\s*\d'
$ruins=@(); foreach($f in @(Get-ChildItem -LiteralPath $Projeto -Recurse -File -Include *.luau,*.lua | Where-Object{ $_.FullName -notmatch '\\(exportar|backup)\\' })){
  $t=[IO.File]::ReadAllText($f.FullName); foreach($m in [regex]::Matches($t,$pad)){ $n=($t.Substring(0,$m.Index) -split "`n").Count; $ruins+="$($f.FullName.Substring($Projeto.Length+1)):$n usa '$($m.Value)'" } }
if($ruins.Count){ 'BLOQUEADO: estes scripts usam recursos de rede, codigo baixado ou compras:'; $ruins; 'Nada foi executado. Revise esses trechos; se forem necessarios, teste a mao no Roblox Studio.'; 'BUILD FAILED'; exit 3 }
if($Acao -eq 'conferir'){ 'Conferencia de seguranca: nenhum uso perigoso nos scripts .luau.'; exit 0 }

function Invoke-Prog([string]$exe,[string[]]$a,[int]$seg){
  $psi=New-Object Diagnostics.ProcessStartInfo $exe; $psi.Arguments=($a|ForEach-Object{ if($_ -match '[\s"]'){'"'+$_.Replace('"','\"')+'"'}else{$_} }) -join ' '
  $psi.WorkingDirectory=$Projeto; $psi.UseShellExecute=$false; $psi.RedirectStandardOutput=$true; $psi.RedirectStandardError=$true; $psi.CreateNoWindow=$true
  $p=[Diagnostics.Process]::Start($psi); $o=$p.StandardOutput.ReadToEndAsync(); $e=$p.StandardError.ReadToEndAsync()
  if(-not $p.WaitForExit($seg*1000)){ & "$env:SystemRoot\System32\taskkill.exe" /PID $p.Id /T /F | Out-Null; "FALHOU: passou de $seg s e foi encerrado (laco infinito?)"; return -1 }
  ($o.Result+"`n"+$e.Result).Trim() -split "`r?`n" | Where-Object{ $_ }
  $p.ExitCode }

$falhou=$false
$c=@(Invoke-Prog "$luau\luau-analyze.exe" @('src') 120); $c|Select-Object -SkipLast 1; if($c[-1] -ne 0){ $falhou=$true; 'FALHOU: luau-analyze achou erros (acima)' }else{ 'Analise: sem erros de tipo ou sintaxe.' }
if(Test-Path -LiteralPath "$Projeto\testes\rodar.luau"){ $c=@(Invoke-Prog "$luau\luau.exe" @('testes/rodar.luau') 60); $c|Select-Object -SkipLast 1; if($c[-1] -ne 0){ $falhou=$true; 'FALHOU: testes (acima)' } }else{ 'Aviso: o projeto nao tem testes\rodar.luau' }
if($falhou){ 'BUILD FAILED'; exit 1 }
if($Acao -eq 'verificar'){ 'BUILD SUCCESSFUL'; exit 0 }

$out=Join-Path $Projeto 'exportar'; New-Item -ItemType Directory -Force $out | Out-Null; $arq=Join-Path $out 'jogo.rbxlx'
$c=@(Invoke-Prog $rojo @('build','default.project.json','-o',$arq) 120); $c|Select-Object -SkipLast 1; if($c[-1] -ne 0){ 'FALHOU: o Rojo nao montou o jogo'; 'BUILD FAILED'; exit 1 }
"Montado: exportar\jogo.rbxlx ($([int]((Get-Item $arq).Length/1KB)) KB)"
if($Acao -eq 'montar'){ 'BUILD SUCCESSFUL'; exit 0 }

$st=Get-ChildItem "$env:LOCALAPPDATA\Roblox\Versions\*\RobloxStudioBeta.exe" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if(-not $st){ 'FALHOU: Roblox Studio nao instalado (rode ferramentas\roblox-studio-instalador\RobloxStudioInstaller.exe)'; exit 2 }
Start-Process -FilePath $st.FullName -ArgumentList @('-task','EditFile','-localPlaceFile',"`"$arq`"")
'Abrindo no Roblox Studio. Para testar o multiplayer: aba Testar > Clientes e servidores > 2 ou 3 jogadores > Iniciar.'
'O que mudar no Studio fica so no Studio; para a Astra ver, mude os .luau aqui (ou salve no Studio como outro arquivo).'
exit 0
