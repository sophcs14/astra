param([Parameter(Mandatory=$true)][string]$Projeto,[Parameter(Mandatory=$true)][string]$Erros,[string]$Modelo='qwen2.5-coder:7b')
# Corretor do ciclo: acha o arquivo citado nos erros, pede ao modelo local (Ollama, so este aparelho) o arquivo inteiro corrigido
# e so grava se passar nas conferencias. O ciclo ja fez backup antes; o teste seguinte decide se a correcao valeu.
$ErrorActionPreference='Stop'; $U8=New-Object Text.UTF8Encoding($false)
for($i=0;$i -lt 20 -and @(Get-Process java,javaw -ErrorAction SilentlyContinue|Where-Object{ $_.MainWindowHandle -eq 0 }).Count;$i++){ Start-Sleep 1 }   # espera o Java do Gradle fechar
if(@(Get-Process java,javaw -ErrorAction SilentlyContinue|Where-Object{ $_.MainWindowHandle -ne 0 }).Count){ 'RECUSADO: ha um Java aberto; a IA local nao roda junto com o Minecraft.'; exit 7 }
try{ $null=Invoke-RestMethod 'http://127.0.0.1:11434/api/tags' -TimeoutSec 3 }catch{ 'RECUSADO: o Ollama local nao esta ligado (ligar-modelo.ps1).'; exit 7 }
$e=[IO.File]::ReadAllText($Erros); $e=$e.Replace(([IO.Path]::GetFullPath($Projeto).TrimEnd('\')+'\'),'')   # caminhos relativos ao projeto
$m=[regex]::Match($e,'res://([\w/.-]+\.gd)'); $rel=$null
if(-not $m.Success){ $m=[regex]::Match($e,'(src[\\/][\w\\/.-]+\.java):\d+: error') }
if($m.Success){ $rel=$m.Groups[1].Value }else{ $m=[regex]::Match($e,'((?:src|testes)[\\/][\w\\/.-]+\.luau)'); if($m.Success){ $rel=$m.Groups[1].Value } }
if(-not $rel){ 'Nao achei nos erros qual arquivo .gd ou .luau corrigir.'; exit 1 }
$f=[IO.Path]::GetFullPath((Join-Path $Projeto $rel)); if(-not $f.StartsWith([IO.Path]::GetFullPath($Projeto)) -or -not(Test-Path -LiteralPath $f)){ "Arquivo fora do projeto ou inexistente: $rel"; exit 1 }
$orig=[IO.File]::ReadAllText($f); if($orig.Length -gt 40000){ "Arquivo grande demais para o modelo local: $rel"; exit 1 }
$ling=if($f.EndsWith('.gd')){'gdscript'}elseif($f.EndsWith('.java')){'java'}else{'luau'}
$errs=(($e -split "`r?`n")|Where-Object{ $_.Trim() }|Select-Object -Unique -First 15) -join "`n"
$q="Corrija o arquivo $rel ($ling, Godot 4.8 se for gdscript) para eliminar estes erros. Mude o minimo necessario e mantenha todo o resto igual.`nERROS:`n$errs`n`nARQUIVO:`n``````$ling`n$orig`n```````nResponda so com o arquivo inteiro corrigido dentro de um bloco ``````$ling."
# Economia: com numero de linha no erro e arquivo grande, manda so o trecho em volta (+-20 linhas) e recebe so o trecho.
$ln=[regex]::Match($e,[regex]::Escape($rel)+':(\d+)'); if(-not $ln.Success){ $ln=[regex]::Match($e,[regex]::Escape([IO.Path]::GetFileName($rel))+':(\d+)') }; if(-not $ln.Success){ $ln=[regex]::Match($e,[regex]::Escape(($rel -replace '\\','/'))+':(\d+)') }
$L=@($orig -split "`n"); $ini=$null
if($ln.Success -and $L.Count -gt 80){ $n=[int]$ln.Groups[1].Value; $ini=[math]::Max(0,$n-21); $fimT=[math]::Min($L.Count-1,$n+19); $trecho=($L[$ini..$fimT]) -join "`n"; $assin=(@($L|Where-Object{ $_ -match '^\s*(func|var|const|signal|class_name|extends|local function|function|(public|private|protected|static)[^=;]*\()\b' }|ForEach-Object{ $_.Trim() })|Select-Object -First 80) -join "`n"
  $q="Em $rel ($ling, Godot 4.8 se for gdscript; Forge 1.20.1 e Java 17 se for java) ha estes erros (o erro esta na linha $n do arquivo, que e a linha $($n-$ini) do trecho abaixo):`n$errs`n`nNOMES DECLARADOS NO ARQUIVO (para usar os nomes certos):`n$assin`n`nTRECHO (linhas $($ini+1) a $($fimT+1)):`n``````$ling`n$trecho`n```````nCorrija mudando o minimo. Responda so com o TRECHO inteiro corrigido (mesmas linhas, mesma indentacao com tabs) dentro de um bloco ``````$ling." }
$corpo=@{model=$Modelo;stream=$false;keep_alive='2m';options=@{num_ctx=8192;temperature=0.1;num_predict=4096};messages=@(@{role='user';content=$q})}|ConvertTo-Json -Depth 5 -Compress
$t0=Get-Date; $r=Invoke-RestMethod 'http://127.0.0.1:11434/api/chat' -Method Post -Body ([Text.Encoding]::UTF8.GetBytes($corpo)) -ContentType 'application/json' -TimeoutSec 900
$b=[regex]::Match($r.message.content,'```[a-zA-Z]*\r?\n([\s\S]*?)```'); if(-not $b.Success){ 'O modelo nao devolveu um bloco de codigo; nada foi gravado.'; exit 1 }
$novo=$b.Groups[1].Value.TrimEnd("`r","`n")
# Mudanca minima: com o mesmo numero de linhas, linha igual (ignorando espacos) volta a ser a original, e linha mudada mantem o recuo original (o modelo troca tabs por espacos e quebra o GDScript).
if($ini -ne $null){ $tl=@($novo -split "`r?`n"); $ot=@($L[$ini..$fimT]); if($tl.Count -eq $ot.Count){ for($k=0;$k -lt $tl.Count;$k++){ $oo=$ot[$k].TrimEnd("`r"); if($tl[$k].Trim() -ceq $oo.Trim()){ $tl[$k]=$oo }else{ $rec=[regex]::Match($oo,'^\s*').Value; if($oo.Trim()){ $tl[$k]=$rec+$tl[$k].TrimStart() } } }; $novo=$tl -join "`n" } }
if($ini -ne $null){ $antes=$(if($ini -gt 0){$L[0..($ini-1)]}else{@()}); $depois=$(if($fimT -lt $L.Count-1){$L[($fimT+1)..($L.Count-1)]}else{@()}); $novo=(@($antes)+@($novo -split "`r?`n")+@($depois)) -join "`n" }
$pad='OS\.(execute|create_process|shell_open|kill|move_to_trash)\b|\b(HTTPRequest|HTTPClient|StreamPeerTCP|TCPServer|UDPServer|WebSocketPeer|JavaScriptBridge)\b|DirAccess\.remove|\b(HttpService|loadstring|MarketplaceService)\b|Runtime\.getRuntime\(\)\.exec|\bProcessBuilder\b|\bnew\s+(URL|Socket)\b|Files\.delete'
if($novo -match $pad -and $orig -notmatch $pad){ "RECUSADO: a correcao usa recurso perigoso ($($Matches[0])); nada foi gravado."; exit 3 }
if($novo.Length -lt $orig.Length*0.6){ 'RECUSADO: a correcao apagou parte grande do arquivo; nada foi gravado.'; exit 3 }
if($ini -ne $null -and $L[$n-1] -ceq @($novo -split "`n")[$n-1]){ "O modelo nao mudou a linha $n do erro; nada foi gravado."; exit 1 }
if($novo -ceq $orig){ 'O modelo devolveu o arquivo sem mudancas.'; exit 1 }
[IO.File]::WriteAllText($f,$novo,$U8)
$ol=$orig -split "`n"; $nl=$novo -split "`n"; $dif=@(Compare-Object $ol $nl).Count
"Corrigido $rel pelo $Modelo em $([int]((Get-Date)-$t0).TotalSeconds) s ($($r.prompt_eval_count)+$($r.eval_count) tokens locais, $dif linhas diferentes)."
