param([int]$Porta=8737,[int]$Minutos=240,[int]$Pai=0,[string]$Projetos="$PSScriptRoot\projetos.json",[string]$Dados="$PSScriptRoot\dados")
# Servidor do painel da Astra. So atende este computador (localhost). Nao abre nada na rede e nao muda nada no Windows.
# A Astra so escreve na copia em dados\areas, com historico para desfazer. O original so muda quando a pessoa revisa e clica em aplicar;
# antes, cada arquivo original e guardado em dados\aplicacoes, e a aplicacao recusa se o original mudou depois da copia.
$ErrorActionPreference='Stop'
$u=New-Object Text.UTF8Encoding($false)
New-Item -ItemType Directory -Force "$Dados\areas","$Dados\estado" | Out-Null
$script:lista=@([IO.File]::ReadAllText($Projetos,$u)|ConvertFrom-Json|ForEach-Object{$_})   # no PowerShell 5.1 a lista chega inteira; ForEach a desmonta
$EL=Split-Path $PSScriptRoot -Parent   # pasta EclipseLink-src
$rng=[Security.Cryptography.RandomNumberGenerator]::Create();$b=New-Object byte[] 24;$rng.GetBytes($b);$chave=[BitConverter]::ToString($b).Replace('-','')
$job=$null
$ESCREVE='\.(java|json|mcmeta|md|txt|lang|toml|gd|tscn|tres|godot|cfg|gdshader|py|luau)$'   # nada que o Windows execute sozinho; .gd e .py so rodam por clique, depois da conferencia de seguranca de jogos3d\rodar.ps1
# Melhorar a Astra: na copia do proprio codigo a IA pode mudar tambem .js, .html e .css (a interface). .ps1, .cs e .cmd (servidor e executaveis) continuam so com voce.
function Get-Escreve($p){ if($p.tipo -eq 'astra' -or $p.tipo -eq 'estudio'){ '\.(js|html|css|md|json|txt)$' }else{ $ESCREVE } }
$SENSIVEL='(^|[\\/])(\.env|id_rsa|id_ed25519|.*\.(pem|key|pfx|p12|jks|keystore)|credentials.*|secrets?\..*)$'
$FORA='^(\.git|\.gradle|\.godot|\.astra|build|run|dist|tools|libs|node_modules|backup)([\\/]|$)'

function Write-Registro([string]$x){ [IO.File]::AppendAllText("$Dados\registro.txt",(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')+' '+($x -replace '[\r\n]+',' ')+"`r`n",$u) }
function Stop-Pedido([int]$c,[string]$m){ $e=New-Object Exception $m; $e.Data['c']=$c; throw $e }
function Get-Projeto([string]$id){ $p=@($script:lista|Where-Object{$_.id -ceq $id}); if($p.Count -ne 1){Stop-Pedido 404 'projeto desconhecido'}; $p[0] }
function Get-Area($p){ "$Dados\areas\$($p.id)" }
function Get-Raiz($p,[string]$onde){ if($onde -eq 'area'){ $a=Get-Area $p; if(-not(Test-Path -LiteralPath $a)){Stop-Pedido 409 'crie a copia de trabalho primeiro'}; $a }else{ [IO.Path]::GetFullPath($p.pasta) } }
# Resolve o caminho, recusa sair da raiz, atalhos, nomes reservados e fluxos alternativos.
function Resolve-Seguro([string]$raiz,[string]$rel){
  if(-not $rel -or $rel.Length -gt 400 -or $rel -match '[:*?"<>|\x00-\x1f]' -or $rel -match '(^|[\\/])\.\.?([\\/]|$)' -or $rel -match '^[\\/]' -or $rel -match '[ .]([\\/]|$)' -or $rel -match '(?i)(^|[\\/])(con|prn|aux|nul|com\d|lpt\d)(\.|[\\/]|$)'){Stop-Pedido 400 'caminho invalido'}
  if($rel -match $FORA){Stop-Pedido 403 'pasta protegida'}; if($rel -match $SENSIVEL){Stop-Pedido 403 'arquivo sensivel'}
  $raiz=[IO.Path]::GetFullPath($raiz).TrimEnd('\'); $f=[IO.Path]::GetFullPath([IO.Path]::Combine($raiz,$rel.Replace('/','\')))
  if(-not $f.StartsWith($raiz+'\',[StringComparison]::OrdinalIgnoreCase)){Stop-Pedido 403 'fora do projeto'}
  $d=$f; while($d.Length -gt $raiz.Length){ if((Test-Path -LiteralPath $d) -and ([IO.File]::GetAttributes($d) -band [IO.FileAttributes]::ReparsePoint)){Stop-Pedido 403 'atalhos nao sao permitidos'}; $d=[IO.Path]::GetDirectoryName($d) }
  $f }
function Get-Arquivos([string]$raiz){
  $raiz=$raiz.TrimEnd('\'); $fila=New-Object Collections.Generic.Queue[string]; $fila.Enqueue($raiz); $r=New-Object Collections.Generic.List[object]
  while($fila.Count -and $r.Count -lt 6000){ $d=New-Object IO.DirectoryInfo $fila.Dequeue()
    foreach($i in $d.GetFileSystemInfos()){ if($i.Attributes -band [IO.FileAttributes]::ReparsePoint){continue}; $rel=$i.FullName.Substring($raiz.Length+1); if($rel -match $FORA -or $rel -match $SENSIVEL){continue}
      if($i -is [IO.DirectoryInfo]){$fila.Enqueue($i.FullName)}else{$r.Add(@{path=$rel.Replace('\','/');s=$i.Length;t=[long](($i.LastWriteTimeUtc.Ticks-621355968000000000)/10000)})} } }
  ,$r }
function Get-Sha([string]$f){ $h=[Security.Cryptography.SHA256]::Create(); try{[BitConverter]::ToString($h.ComputeHash([IO.File]::ReadAllBytes($f))).Replace('-','').ToLower()}finally{$h.Dispose()} }
function Get-Recursos{
  $o=Get-CimInstance Win32_OperatingSystem; $v=0L; $k='HKLM:\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}\0*'
  Get-ItemProperty $k -Name 'HardwareInformation.qwMemorySize' -ErrorAction SilentlyContinue | ForEach-Object { $x=[long]$_.'HardwareInformation.qwMemorySize'; if($x -gt $v){$v=$x} }
  $us=0L; try{ $us=[long]((Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUAdapterMemory -ErrorAction Stop|Measure-Object DedicatedUsage -Maximum).Maximum) }catch{}
  $j=@(Get-Process java,javaw -ErrorAction SilentlyContinue).Count -gt 0
  @{ramTotal=[long]$o.TotalVisibleMemorySize*1KB;ramLivre=[long]$o.FreePhysicalMemory*1KB;vramTotal=$v;vramLivre=$v-$us;jogo=$j;gpu=$false} }
# Como o original estava quando a copia foi feita (ou na ultima aplicacao). Sem isso, nao se aplica por cima de mudancas feitas fora da Astra.
function Get-Base($p,[string]$r,[string]$rel){
  # Desfazer segue a ordem inversa (o servidor confere), entao: a aplicacao mais nova ainda valida manda; se todas foram desfeitas, vale o "antes" da mais antiga.
  $ap="$Dados\aplicacoes\$($p.id)"; $velho=$null; if(Test-Path -LiteralPath $ap){ foreach($x in (Get-ChildItem -LiteralPath $ap -Directory|Sort-Object Name -Descending)){ $i="$($x.FullName)\info.json"; if(-not(Test-Path -LiteralPath $i)){continue}; $j=[IO.File]::ReadAllText($i,$u)|ConvertFrom-Json; foreach($k in @($j.itens)){ if($k.path -ceq $rel){ if(-not $j.desfeita){return @{tem=$true;sha=$k.depois}}; $velho=@{tem=$true;sha=$k.antes} } } }; if($velho){return $velho} }
  $h="$r\.astra"; if(Test-Path -LiteralPath $h){ foreach($x in (Get-ChildItem -LiteralPath $h -Directory|Sort-Object Name)){ $i="$($x.FullName)\info.json"; if(-not(Test-Path -LiteralPath $i)){continue}; $j=[IO.File]::ReadAllText($i,$u)|ConvertFrom-Json; if($j.path -ceq $rel){ if($j.existia){return @{tem=$true;sha=(Get-Sha "$($x.FullName)\antes")}}; return @{tem=$true;sha=$null} } } }
  $m="$r\.astra\base.json"; if(Test-Path -LiteralPath $m){ $j=[IO.File]::ReadAllText($m,$u)|ConvertFrom-Json; $v=$j.PSObject.Properties[$rel]; return @{tem=$true;sha=$(if($v){[string]$v.Value}else{$null})} }
  @{tem=$false} }
function Stop-Trabalho{ if($script:job -and -not $script:job.p.HasExited){ if($IsMacOS){ $script:job.p.Kill($true) } else { & "$env:SystemRoot\System32\taskkill.exe" /PID $script:job.p.Id /T /F | Out-Null }; $script:job.cancelado=$true; Write-Registro "PARADO comando $($script:job.nome)" } }

function Get-Comfy{ $x=Get-ChildItem "$EL\ferramentas\comfyui-*\ComfyUI_windows_portable\python_embeded\python.exe" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1; @{exe=$(if($x){$x.FullName}else{$null});dir=$(if($x){Split-Path (Split-Path $x.FullName -Parent) -Parent}else{$null})} }
function Test-Comfy{ try{ $null=Invoke-RestMethod 'http://127.0.0.1:8188/system_stats' -TimeoutSec 2; $true }catch{ $false } }
function Stop-Comfy{ if($script:comfy -and -not $script:comfy.HasExited){ & "$env:SystemRoot\System32\taskkill.exe" /PID $script:comfy.Id /T /F | Out-Null; Write-Registro "DESLIGOU ComfyUI PID $($script:comfy.Id)" }; $script:comfy=$null }
function Get-Imagem([string]$n){ if($n -notmatch '^[\w.-]{1,120}\.png$'){Stop-Pedido 400 'nome invalido'}; $f="$Dados\imagens\$n"; if(-not(Test-Path -LiteralPath $f -PathType Leaf)){Stop-Pedido 404 'imagem nao encontrada'}; 'data:image/png;base64,'+[Convert]::ToBase64String([IO.File]::ReadAllBytes($f)) }
# ---- Estudio 2D: puppets de fontes autorizadas pelo usuario (Openverse e OpenGameArt). So HTTPS, so licencas livres para uso e modificacao, nada e executado.
function Get-Web([string]$url,[long]$max=15MB,[bool]$log=$true){
  for($i=0;$i -lt 4;$i++){
    if($url -notmatch '^https://[\w.-]+(:\d+)?/'){ Stop-Pedido 400 "endereco recusado (so HTTPS): $url" }
    $rq=[Net.HttpWebRequest]::Create($url); $rq.UserAgent='AstraEstudio2D/1.0'; $rq.Timeout=25000; $rq.ReadWriteTimeout=25000; $rq.AllowAutoRedirect=$false
    try{ $rs=$rq.GetResponse() }catch{ $ex=$_.Exception; while($ex -and -not($ex -is [Net.WebException])){$ex=$ex.InnerException}; if($ex -and $ex.Response){$rs=$ex.Response}else{ Stop-Pedido 502 "sem conexao com $(([Uri]$url).Host)" } }
    $cod=[int]$rs.StatusCode
    if($cod -ge 300 -and $cod -lt 400){ $loc=$rs.Headers['Location']; $rs.Close(); $url=(New-Object Uri ([Uri]$url),$loc).AbsoluteUri; continue }
    if($cod -ne 200){ $rs.Close(); Stop-Pedido 502 "o site $(([Uri]$url).Host) respondeu $cod" }
    if($rs.ContentLength -gt $max){ $rs.Close(); Stop-Pedido 413 'arquivo grande demais' }
    $st=$rs.GetResponseStream(); $ms=New-Object IO.MemoryStream; $buf=New-Object byte[] 65536
    while(($n=$st.Read($buf,0,$buf.Length)) -gt 0){ $ms.Write($buf,0,$n); if($ms.Length -gt $max){ $rs.Close(); Stop-Pedido 413 'arquivo grande demais' } }
    $rs.Close(); if($log){ Write-Registro "conexao externa (estudio 2D): $(([Uri]$url).Host) $($ms.Length) bytes" }; return ,$ms.ToArray()
  }; Stop-Pedido 502 'redirecionamentos demais'
}
function Get-TipoImg([byte[]]$b){ if(-not $b -or $b.Length -lt 12){return $null}
  if($b[0] -eq 0x89 -and $b[1] -eq 0x50 -and $b[2] -eq 0x4E -and $b[3] -eq 0x47){return 'image/png'}
  if($b[0] -eq 0xFF -and $b[1] -eq 0xD8 -and $b[2] -eq 0xFF){return 'image/jpeg'}
  if($b[0] -eq 0x47 -and $b[1] -eq 0x49 -and $b[2] -eq 0x46){return 'image/gif'}
  if($b[0] -eq 0x52 -and $b[1] -eq 0x49 -and $b[2] -eq 0x46 -and $b[3] -eq 0x46 -and $b[8] -eq 0x57 -and $b[9] -eq 0x45 -and $b[10] -eq 0x42 -and $b[11] -eq 0x50){return 'image/webp'}
  $t=[Text.Encoding]::UTF8.GetString($b,0,[Math]::Min($b.Length,4096)).TrimStart([char]0xFEFF).TrimStart()
  if($t -match '^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*|<!DOCTYPE[^\[>]*>\s*)*<svg[\s>]'){ if([Text.Encoding]::UTF8.GetString($b) -match '<!ENTITY'){return $null}; return 'image/svg+xml' }
  return $null }
function Get-NomeLicenca($l,$v){ $l=[string]$l; if($l -eq 'cc0'){'CC0 (dominio publico)'}elseif($l -eq 'pdm'){'Dominio publico'}else{"CC $($l.ToUpper()) $v"} }
function Get-InfoPuppet($fonte,$id){ $id=[string]$id
  if($fonte -eq 'openverse'){ if($id -notmatch '^[0-9a-f-]{36}$'){Stop-Pedido 400 'id invalido'}
    $x=[Text.Encoding]::UTF8.GetString((Get-Web "https://api.openverse.org/v1/images/$id/" 1MB))|ConvertFrom-Json
    if(@('cc0','pdm','by','by-sa') -notcontains [string]$x.license){Stop-Pedido 403 "a licenca $($x.license) nao permite modificar; nao importei"}
    return @{fonte='Openverse';id=$id;nome=[string]$x.title;autor=[string]$x.creator;licenca=(Get-NomeLicenca $x.license $x.license_version);urlLicenca=[string]$x.license_url;pagina=[string]$x.foreign_landing_url;arquivo=[string]$x.url;tamanho=$x.filesize} }
  if($fonte -eq 'opengameart'){ if($id -notmatch '^[\w-]{1,120}$'){Stop-Pedido 400 'id invalido'}
    $h=[Text.Encoding]::UTF8.GetString((Get-Web "https://opengameart.org/content/$id" 3MB))
    $ls=@([regex]::Matches($h,"class='license-name'>([^<]{1,40})<")|ForEach-Object{$_.Groups[1].Value.Trim()}); $ok=@($ls|Where-Object{$_ -match '^(CC0|CC-BY(-SA)? [34]\.0|OGA-BY [34]\.0)$'})
    if(-not $ok.Count){Stop-Pedido 403 "licenca nao permite uso livre ($($ls -join ', ')); nao importei"}
    $a=[regex]::Match($h,'<a href="(https://opengameart\.org/sites/default/files/[^"]{1,250}\.(png|svg))" type="[^";]+; length=(\d+)"'); if(-not $a.Success){Stop-Pedido 404 'esta pagina nao tem arquivo PNG ou SVG'}
    $au=[regex]::Match($h,'field-name-author-submitter[\s\S]{0,400}?<a href="/users/[^"]+">([^<]{1,80})</a>').Groups[1].Value; $ti=[regex]::Match($h,'<title>([^<|]{1,200})').Groups[1].Value.Trim()
    return @{fonte='OpenGameArt';id=$id;nome=[Net.WebUtility]::HtmlDecode($ti);autor=[Net.WebUtility]::HtmlDecode($au);licenca=($ok[0]);urlLicenca='';pagina="https://opengameart.org/content/$id";arquivo=$a.Groups[1].Value;tamanho=[long]$a.Groups[3].Value} }
  Stop-Pedido 400 'fonte nao autorizada' }

function Save-ListaProjetos([string]$motivo,[scriptblock]$mudar){ Copy-Item -LiteralPath $Projetos -Destination "$Dados\projetos-$(Get-Date -Format 'yyyyMMdd-HHmmss-fff').json"; . $mudar; [IO.File]::WriteAllText($Projetos,(ConvertTo-Json -InputObject @($script:lista) -Depth 6),$u); Write-Registro "PROJETOS: $motivo" }
function New-IdProjeto([string]$nome){ if($nome.Length -lt 2 -or $nome.Length -gt 40 -or $nome -match '[\\/:*?"<>|]'){Stop-Pedido 400 'nome invalido: de 2 a 40 letras, sem \ / : * ? " < > |'}; $id=($nome.ToLower().Normalize([Text.NormalizationForm]::FormD) -replace '\p{Mn}','' -replace '[^a-z0-9]+','-').Trim('-'); if(-not $id -or @($script:lista|Where-Object{$_.id -eq $id}).Count){Stop-Pedido 409 'ja existe um projeto com esse nome'}; $id }
function Get-JdkMod(){ $s=@($script:lista|Where-Object{$_.tipo -eq 'mod' -and $_.compilar.java -and (Test-Path -LiteralPath $_.compilar.java)}); if($s.Count){[string]$s[0].compilar.java}else{$null} }
function Invoke-Rota($q,[string]$corpo){
  $rota=$q.Url.AbsolutePath.Substring(5); $post=$q.HttpMethod -eq 'POST'; $arg=@{}; foreach($k in $q.QueryString.AllKeys){ if($k){$arg[$k]=$q.QueryString[$k]} }
  if($post -and $corpo -and $rota -ne 'estado'){ $d=$corpo|ConvertFrom-Json }else{ $d=$null }
  switch("$($q.HttpMethod) $rota"){
   'GET projetos' { return @{projetos=@($script:lista|ForEach-Object{ @{id=$_.id;nome=$_.nome;pacote=$_.pacote;contexto=$_.contexto;area=(Test-Path -LiteralPath (Get-Area $_));compila=[bool]$_.compilar;tipo=$(if($_.tipo){[string]$_.tipo}else{'mod'});pasta=[string]$_.pasta} })} }
   'GET recursos' { return Get-Recursos }
   'GET puppets/buscar' { $q=([string]$arg.q).Trim(); if($q.Length -lt 2 -or $q.Length -gt 80){Stop-Pedido 400 'escreva de 2 a 80 letras'}; $fo=$(if($arg.fonte -eq 'opengameart'){'opengameart'}else{'openverse'}); $e=[Uri]::EscapeDataString($q); $r=New-Object Collections.ArrayList
     if($fo -eq 'opengameart'){ $h=[Text.Encoding]::UTF8.GetString((Get-Web "https://opengameart.org/art-search-advanced?keys=$e&field_art_type_tid%5B%5D=9" 3MB))
       foreach($m in [regex]::Matches($h,'art-preview-title"><a href="/content/([\w-]{1,120})">([^<]{1,200})</a>[\s\S]{0,700}?<img src=''(https://opengameart\.org/sites/default/files/styles/thumbnail/[^'']{1,300})''')){ [void]$r.Add(@{fonte=$fo;id=$m.Groups[1].Value;titulo=[Net.WebUtility]::HtmlDecode($m.Groups[2].Value);autor='';licenca='(confira ao importar)';mini=$m.Groups[3].Value}); if($r.Count -ge 12){break} } }
     else{ $j=[Text.Encoding]::UTF8.GetString((Get-Web "https://api.openverse.org/v1/images/?q=$e&license=cc0,pdm,by,by-sa&extension=$(if($arg.tipo -eq 'fundo'){'jpg,png'}else{'png,svg'})&page_size=12" 3MB))|ConvertFrom-Json
       foreach($x in $j.results){ if($x.id -match '^[0-9a-f-]{36}$'){ [void]$r.Add(@{fonte=$fo;id=$x.id;titulo=[string]$x.title;autor=[string]$x.creator;licenca=(Get-NomeLicenca $x.license $x.license_version);mini="https://api.openverse.org/v1/images/$($x.id)/thumb/"}) } } }
     foreach($x in $r){ try{ $b=Get-Web $x.mini 400KB $false; $t=Get-TipoImg $b; $x.mini=$(if($t -and $t -ne 'image/svg+xml'){"data:$t;base64,"+[Convert]::ToBase64String($b)}else{''}) }catch{ $x.mini='' } }
     Write-Registro "estudio 2D: busca de puppets em $fo ('$q'): $($r.Count) resultados"; return @{resultados=@($r)} }
   'GET puppets/info' { return (Get-InfoPuppet $arg.fonte $arg.id) }
   'POST puppets/baixar' { $i=Get-InfoPuppet $d.fonte $d.id; $b=Get-Web $i.arquivo 15MB; $t=Get-TipoImg $b; if(-not $t){Stop-Pedido 415 'o arquivo baixado nao e uma imagem PNG, JPEG, GIF, WEBP ou SVG valida; descartado'}
     Write-Registro "estudio 2D: puppet baixado de $($i.fonte) ($($i.licenca), $($i.autor)): $($i.arquivo) $($b.Length) bytes, $t"; $i.dados="data:$t;base64,"+[Convert]::ToBase64String($b); $i.tipo=$t; return $i }
   'GET listar' { $p=Get-Projeto $arg.p; return @{arquivos=(Get-Arquivos (Get-Raiz $p $arg.onde))} }
   'GET ler' { $p=Get-Projeto $arg.p; $f=Resolve-Seguro (Get-Raiz $p $arg.onde) $arg.path; if(-not(Test-Path -LiteralPath $f -PathType Leaf)){Stop-Pedido 404 'arquivo nao encontrado'}; if((Get-Item -LiteralPath $f).Length -gt 1MB){Stop-Pedido 413 'arquivo grande demais'}; return @{texto=[IO.File]::ReadAllText($f,$u);sha=(Get-Sha $f)} }
   'GET estado' { if($arg.nome -notmatch '^(memoria|economia|indice)$'){Stop-Pedido 400 'nome invalido'}; $p=Get-Projeto $arg.p; $f="$Dados\estado\$($p.id).$($arg.nome).json"; if(Test-Path -LiteralPath $f){return [IO.File]::ReadAllText($f,$u)}; return 'null' }
   'POST estado' { if($arg.nome -notmatch '^(memoria|economia|indice)$' -or -not $corpo.StartsWith('{')){Stop-Pedido 400 'nome ou conteudo invalido'}; $p=Get-Projeto $arg.p; $f="$Dados\estado\$($p.id).$($arg.nome).json"; [IO.File]::WriteAllText("$f.novo",$corpo,$u); Move-Item -LiteralPath "$f.novo" -Destination $f -Force; return @{ok=$true} }
   'POST area' { $p=Get-Projeto $d.p; $a=Get-Area $p; if(Test-Path -LiteralPath $a){Stop-Pedido 409 'a copia de trabalho ja existe'}; $o=[IO.Path]::GetFullPath($p.pasta)
     $t="$a.novo"; if(Test-Path -LiteralPath $t){Stop-Pedido 409 'ha uma copia incompleta em dados\areas; confira antes'}; New-Item -ItemType Directory $t|Out-Null
     $itens=@($p.copiar); if($itens -contains '*'){ $itens=@(Get-ChildItem -LiteralPath $o -Force|Where-Object{ $_.Name -notmatch '^(\.godot|\.astra|\.git|backup|foto\.png)$' }|ForEach-Object Name) }
     foreach($n in $itens){ if($n -match '[\\/:]|\.\.'){Stop-Pedido 400 'item invalido em copiar'}; $x=Join-Path $o $n; if(Test-Path -LiteralPath $x){ Copy-Item -LiteralPath $x -Destination $t -Recurse } }; Move-Item -LiteralPath $t -Destination $a
     $bs=@{}; foreach($x in (Get-Arquivos $a)){ if($x.path -match (Get-Escreve $p)){ $bs[$x.path]=Get-Sha (Join-Path $a $x.path.Replace('/','\')) } }; New-Item -ItemType Directory -Force "$a\.astra"|Out-Null; [IO.File]::WriteAllText("$a\.astra\base.json",(ConvertTo-Json -InputObject $bs -Compress),$u)
     Write-Registro "COPIA criada $($p.id)"; return @{ok=$true} }
   'POST escrever' { $p=Get-Projeto $d.p; $r=Get-Raiz $p 'area'; $f=Resolve-Seguro $r $d.path; if($f -notmatch (Get-Escreve $p)){Stop-Pedido 403 'este tipo de arquivo nao pode ser alterado pela Astra'}; if($d.texto.Length -gt 1MB){Stop-Pedido 413 'texto grande demais'}
     $existe=Test-Path -LiteralPath $f; if($existe){ if((Get-Sha $f) -cne $d.sha){Stop-Pedido 409 'o arquivo mudou; leia de novo'} }elseif($d.sha){Stop-Pedido 409 'o arquivo nao existe mais'}
     $id=(Get-Date -Format 'yyyyMMdd-HHmmss-fff'); $h="$r\.astra\$id"; New-Item -ItemType Directory -Force $h|Out-Null; if($existe){[IO.File]::Copy($f,"$h\antes")}
     New-Item -ItemType Directory -Force ([IO.Path]::GetDirectoryName($f))|Out-Null; $tmp="$f.astra-novo"; [IO.File]::WriteAllText($tmp,$d.texto,$u); if($existe){[IO.File]::Replace($tmp,$f,[NullString]::Value)}else{[IO.File]::Move($tmp,$f)}; $sha=Get-Sha $f
     [IO.File]::WriteAllText("$h\info.json",(@{id=$id;path=$d.path;existia=$existe;depois=$sha;motivo=[string]$d.motivo;desfeita=$false}|ConvertTo-Json -Compress),$u); Write-Registro "ALTEROU $($p.id) $($d.path) ($id): $($d.motivo)"; return @{id=$id;sha=$sha} }
   'GET historico' { $p=Get-Projeto $arg.p; $h="$(Get-Raiz $p 'area')\.astra"; $l=@(); if(Test-Path -LiteralPath $h){ $l=@(Get-ChildItem -LiteralPath $h -Directory|Sort-Object Name -Descending|Select-Object -First 60|ForEach-Object{ $i="$($_.FullName)\info.json"; if(Test-Path -LiteralPath $i){[IO.File]::ReadAllText($i,$u)|ConvertFrom-Json} }) }; return @{itens=$l} }
   'POST desfazer' { if($d.id -notmatch '^\d{8}-\d{6}-\d{3}$'){Stop-Pedido 400 'alteracao invalida'}; $p=Get-Projeto $d.p; $r=Get-Raiz $p 'area'; $h="$r\.astra\$($d.id)"; $i=[IO.File]::ReadAllText("$h\info.json",$u)|ConvertFrom-Json; if($i.desfeita){Stop-Pedido 409 'ja foi desfeita'}; $f=Resolve-Seguro $r $i.path
     if(-not(Test-Path -LiteralPath $f) -or (Get-Sha $f) -cne $i.depois){Stop-Pedido 409 'o arquivo recebeu mudancas mais novas; desfaca a mais recente primeiro'}
     if($i.existia){[IO.File]::Copy("$h\antes",$f,$true)}else{Move-Item -LiteralPath $f -Destination "$h\criado"}; $i.desfeita=$true; [IO.File]::WriteAllText("$h\info.json",($i|ConvertTo-Json -Compress),$u); Write-Registro "DESFEZ $($p.id) $($i.path) ($($d.id))"; return @{ok=$true} }
   'GET pendentes' { $p=Get-Projeto $arg.p; $r=Get-Raiz $p 'area'; $o=Get-Raiz $p 'original'; $l=@()
     foreach($a in (Get-Arquivos $r)){ $rel=$a.path; if($rel -notmatch (Get-Escreve $p)){continue}; $fo=Resolve-Seguro $o $rel; $sa=Get-Sha (Resolve-Seguro $r $rel); $so=$(if(Test-Path -LiteralPath $fo -PathType Leaf){Get-Sha $fo}else{$null}); if($sa -ceq $so){continue}
       $b=Get-Base $p $r $rel; $l+=@{path=$rel;area=$sa;original=$so;pronto=($b.tem -and $b.sha -ceq $so)} }
     return @{itens=$l} }
   # Leva arquivos revisados da copia para o projeto original. Guarda antes cada original em dados\aplicacoes, para desfazer.
   'POST aplicar' { $p=Get-Projeto $d.p; $r=Get-Raiz $p 'area'; $o=Get-Raiz $p 'original'; $it=@($d.itens); if($it.Count -lt 1 -or $it.Count -gt 50){Stop-Pedido 400 'escolha de 1 a 50 arquivos'}
     if($script:job -and -not $script:job.p.HasExited){Stop-Pedido 409 'ha uma compilacao em andamento'}; $plano=@()
     foreach($x in $it){ $rel=[string]$x.path; $fa=Resolve-Seguro $r $rel; $fo=Resolve-Seguro $o $rel; if($fo -notmatch (Get-Escreve $p)){Stop-Pedido 403 "tipo de arquivo nao permitido: $rel"}; if(-not(Test-Path -LiteralPath $fa -PathType Leaf)){Stop-Pedido 404 "nao existe na copia: $rel"}
       $sa=Get-Sha $fa; $ex=Test-Path -LiteralPath $fo -PathType Leaf; $so=$(if($ex){Get-Sha $fo}else{$null}); $vo=$(if($x.original){[string]$x.original}else{$null})
       if($sa -cne [string]$x.area -or $so -cne $vo){Stop-Pedido 409 "$rel mudou desde a revisao; revise de novo"}
       $b=Get-Base $p $r $rel; if(-not($b.tem -and $b.sha -ceq $so)){Stop-Pedido 409 "o original de $rel mudou depois da copia; nao aplico por cima"}
       $plano+=@{rel=$rel;fa=$fa;fo=$fo;ex=$ex;so=$so;sa=$sa} }
     $id=Get-Date -Format 'yyyyMMdd-HHmmss-fff'; $bk="$Dados\aplicacoes\$($p.id)\$id"; New-Item -ItemType Directory -Force "$bk\antes"|Out-Null; $reg=@()
     foreach($x in $plano){ if($x.ex){ $dst=Join-Path "$bk\antes" $x.rel.Replace('/','\'); New-Item -ItemType Directory -Force ([IO.Path]::GetDirectoryName($dst))|Out-Null; [IO.File]::Copy($x.fo,$dst) }; $reg+=@{path=$x.rel;existia=$x.ex;antes=$x.so;depois=$x.sa} }
     [IO.File]::WriteAllText("$bk\info.json",(@{id=$id;itens=$reg;desfeita=$false;motivo=[string]$d.motivo}|ConvertTo-Json -Depth 4 -Compress),$u)
     foreach($x in $plano){ New-Item -ItemType Directory -Force ([IO.Path]::GetDirectoryName($x.fo))|Out-Null; $tmp="$($x.fo).astra-novo"; [IO.File]::Copy($x.fa,$tmp,$true); if($x.ex){[IO.File]::Replace($tmp,$x.fo,[NullString]::Value)}else{[IO.File]::Move($tmp,$x.fo)}; Write-Registro "APLICOU $($p.id) $($x.rel) ($id)" }
     return @{id=$id;arquivos=$plano.Count;backup=$bk} }
   'GET aplicacoes' { $p=Get-Projeto $arg.p; $ap="$Dados\aplicacoes\$($p.id)"; $l=@(); if(Test-Path -LiteralPath $ap){ $l=@(Get-ChildItem -LiteralPath $ap -Directory|Sort-Object Name -Descending|Select-Object -First 30|ForEach-Object{ $i="$($_.FullName)\info.json"; if(Test-Path -LiteralPath $i){[IO.File]::ReadAllText($i,$u)|ConvertFrom-Json} }) }; return @{itens=$l} }
   'POST desaplicar' { if($d.id -notmatch '^\d{8}-\d{6}-\d{3}$'){Stop-Pedido 400 'aplicacao invalida'}; $p=Get-Projeto $d.p; $o=Get-Raiz $p 'original'; $bk="$Dados\aplicacoes\$($p.id)\$($d.id)"; if(-not(Test-Path -LiteralPath "$bk\info.json")){Stop-Pedido 404 'aplicacao nao encontrada'}
     $j=[IO.File]::ReadAllText("$bk\info.json",$u)|ConvertFrom-Json; if($j.desfeita){Stop-Pedido 409 'ja foi desfeita'}
     foreach($i in @($j.itens)){ $fo=Resolve-Seguro $o $i.path; if(-not(Test-Path -LiteralPath $fo -PathType Leaf) -or (Get-Sha $fo) -cne $i.depois){Stop-Pedido 409 "$($i.path) mudou depois da aplicacao; nada foi desfeito"} }
     $k=0; foreach($i in @($j.itens)){ $fo=Resolve-Seguro $o $i.path; if($i.existia){ [IO.File]::Copy((Join-Path "$bk\antes" $i.path.Replace('/','\')),$fo,$true) }else{ $k++; New-Item -ItemType Directory -Force "$bk\criados"|Out-Null; Move-Item -LiteralPath $fo -Destination "$bk\criados\$k-$([IO.Path]::GetFileName($fo))" } }
     $j.desfeita=$true; [IO.File]::WriteAllText("$bk\info.json",($j|ConvertTo-Json -Depth 4 -Compress),$u); Write-Registro "DESFEZ aplicacao $($p.id) ($($d.id))"; return @{ok=$true} }
   # Jogos 3D: so as acoes fixas de jogos3d\rodar.ps1, sempre na COPIA do projeto (nada vindo do pedido vira comando).
   'POST jogo3d' { $p=Get-Projeto $d.p; $rb=($p.tipo -eq 'roblox'); if($p.tipo -ne 'godot' -and -not $rb){Stop-Pedido 400 'este projeto nao e um jogo Godot nem Roblox'}; $ac=[string]$d.acao; if($ac -cnotin $(if($rb){@('verificar','montar','studio')}else{@('gerar','testar','jogar','editor','roblox','exportar')})){Stop-Pedido 400 'acao invalida'}
     $r=Get-Raiz $p 'area'; $rs=$(if($rb){"$EL\roblox\rodar.ps1"}else{"$EL\jogos3d\rodar.ps1"}); if(-not(Test-Path -LiteralPath $rs)){Stop-Pedido 404 'jogos3d\rodar.ps1 nao encontrado'}
     if($script:job -and -not $script:job.p.HasExited){Stop-Pedido 409 'ja ha um trabalho em andamento'}; if($ac -in 'gerar','testar','roblox','exportar' -and (Get-Recursos).ramLivre -lt 3GB){Stop-Pedido 409 'menos de 3 GB de RAM livres'}
     $ps=$(if($IsMacOS){ (Get-Process -Id $PID).Path }else{ "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" }); $arg="-NoProfile -ExecutionPolicy Bypass -File `"$rs`" -Acao $ac -Projeto `"$r`""
     $log="$Dados\jogo3d.txt"; $pr=Start-Process -FilePath $ps -ArgumentList $arg -WindowStyle Hidden -RedirectStandardOutput $log -RedirectStandardError "$log.erros" -PassThru; $null=$pr.Handle
     if($ac -in 'jogar','editor','studio'){ $null=$pr.WaitForExit(60000); $txt=$(if(Test-Path -LiteralPath $log){[IO.File]::ReadAllText($log)}else{''}); Write-Registro "JOGO3D $ac $($p.id)"; return @{ok=($pr.HasExited -and $pr.ExitCode -eq 0);texto=$txt} }
     $script:job=@{p=$pr;log=$log;nome="jogo3d $ac $($p.id)";cancelado=$false;t=Get-Date}; Write-Registro "INICIOU jogo3d $ac $($p.id) PID $($pr.Id)"; return @{ok=$true} }
   # ---- Gerenciamento de projetos: renomear, duplicar, excluir (vai para a lixeira, recuperavel), importar existente, Melhorar a Astra ----
   'POST projeto/renomear' { $p=Get-Projeto $d.p; $nome=([string]$d.nome).Trim(); if($nome.Length -lt 2 -or $nome.Length -gt 40 -or $nome -match '[\\/:*?"<>|]'){Stop-Pedido 400 'nome invalido'}
     Save-ListaProjetos "renomeou $($p.id): '$($p.nome)' -> '$nome'" { $p.nome=$nome }; return @{ok=$true} }
   'POST projeto/duplicar' { $p=Get-Projeto $d.p; if($p.tipo -in 'mod','astra'){Stop-Pedido 400 'para mods e para a Astra use a copia de trabalho (Alteracoes); duplicar a pasta inteira nao e seguro aqui'}
     $nome=([string]$d.nome).Trim(); if(-not $nome){$nome="$($p.nome) (copia)"}; $id=New-IdProjeto $nome; $o=[IO.Path]::GetFullPath($p.pasta); $dest="$EL\projetos\$id"; if(Test-Path -LiteralPath $dest){Stop-Pedido 409 "a pasta projetos\$id ja existe"}
     New-Item -ItemType Directory -Force "$EL\projetos"|Out-Null; Copy-Item -LiteralPath $o -Destination $dest -Recurse
     $novo=($p|ConvertTo-Json -Depth 6|ConvertFrom-Json); $novo.id=$id; $novo.nome=$nome; $novo.pasta=$dest; Save-ListaProjetos "duplicou $($p.id) em $id ($dest)" { $script:lista=@($script:lista)+$novo }; return @{id=$id;pasta=$dest} }
   'POST projeto/excluir' { $p=Get-Projeto $d.p; if($p.tipo -eq 'astra'){Stop-Pedido 400 'a Astra nao pode excluir a si mesma'}; if($d.confirmar -cne $p.nome){Stop-Pedido 400 'para confirmar, escreva o nome exato do projeto'}
     $id=Get-Date -Format 'yyyyMMdd-HHmmss'; $lx="$Dados\lixeira\$id-$($p.id)"; New-Item -ItemType Directory -Force $lx|Out-Null; $o=[IO.Path]::GetFullPath($p.pasta); $dentro=$o.StartsWith("$EL\projetos\",[StringComparison]::OrdinalIgnoreCase)
     # So pastas criadas pela Astra (EclipseLink-src\projetos) vao para a lixeira; as de fora (como o SWEM) ficam onde estao e so saem da lista.
     if($dentro -and (Test-Path -LiteralPath $o)){ Move-Item -LiteralPath $o -Destination "$lx\pasta" }; $a=Get-Area $p; if(Test-Path -LiteralPath $a){ Move-Item -LiteralPath $a -Destination "$lx\area" }
     [IO.File]::WriteAllText("$lx\projeto.json",(@{projeto=$p;pastaMovida=($dentro);quando=(Get-Date -Format 's')}|ConvertTo-Json -Depth 8),$u)
     Save-ListaProjetos "EXCLUIU projeto $($p.id) (lixeira $lx; pasta movida: $dentro)" { $script:lista=@($script:lista|Where-Object{$_.id -cne $p.id}) }; return @{ok=$true;lixeira=$lx;pastaMovida=$dentro} }
   'GET lixeira' { $l=@(); if(Test-Path -LiteralPath "$Dados\lixeira"){ $l=@(Get-ChildItem -LiteralPath "$Dados\lixeira" -Directory|Sort-Object Name -Descending|ForEach-Object{ $j=[IO.File]::ReadAllText("$($_.FullName)\projeto.json",$u)|ConvertFrom-Json; @{item=$_.Name;id=$j.projeto.id;nome=$j.projeto.nome;tipo=$j.projeto.tipo;quando=$j.quando} }) }; return @{itens=$l} }
   'POST projeto/recuperar' { if($d.item -notmatch '^\d{8}-\d{6}-[a-z0-9-]+$'){Stop-Pedido 400 'item invalido'}; $lx="$Dados\lixeira\$($d.item)"; if(-not(Test-Path -LiteralPath "$lx\projeto.json")){Stop-Pedido 404 'nao esta na lixeira'}
     $j=[IO.File]::ReadAllText("$lx\projeto.json",$u)|ConvertFrom-Json; $p=$j.projeto; if(@($script:lista|Where-Object{$_.id -eq $p.id}).Count){Stop-Pedido 409 'ja existe um projeto com esse id; renomeie o outro antes'}
     if($j.pastaMovida){ if(Test-Path -LiteralPath $p.pasta){Stop-Pedido 409 "a pasta $($p.pasta) ja existe de novo"}; Move-Item -LiteralPath "$lx\pasta" -Destination $p.pasta }; if(Test-Path -LiteralPath "$lx\area"){ $a=Get-Area $p; if(-not(Test-Path -LiteralPath $a)){ Move-Item -LiteralPath "$lx\area" -Destination $a } }
     Save-ListaProjetos "RECUPEROU projeto $($p.id) da lixeira" { $script:lista=@($script:lista)+$p }; Remove-Item -LiteralPath "$lx\projeto.json"; Remove-Item -LiteralPath $lx -Recurse -ErrorAction SilentlyContinue; return @{ok=$true;id=$p.id} }
   'POST projeto/importar' { $nome=([string]$d.nome).Trim(); $tipo=[string]$d.tipo; if($tipo -cnotin 'mod','godot','roblox','animacao'){Stop-Pedido 400 'tipo invalido'}; $o=[IO.Path]::GetFullPath([string]$d.pasta)
     if(-not(Test-Path -LiteralPath $o -PathType Container)){Stop-Pedido 404 'pasta nao encontrada'}; if(-not $o.StartsWith($env:USERPROFILE,[StringComparison]::OrdinalIgnoreCase) -or $o -match '\\(AppData|Windows)\\'){Stop-Pedido 403 'so pastas dentro da sua pasta de usuario (fora de AppData)'}
     if($tipo -eq 'mod' -and -not(Test-Path -LiteralPath "$o\build.gradle")){Stop-Pedido 400 'nao parece um mod Forge: falta build.gradle'}; if($tipo -eq 'godot' -and -not(Test-Path -LiteralPath "$o\project.godot")){Stop-Pedido 400 'nao parece um projeto Godot: falta project.godot'}
     if(-not $nome){$nome=Split-Path $o -Leaf}; $id=New-IdProjeto $nome
     $novo=[pscustomobject]@{id=$id;nome=$nome;tipo=$tipo;pasta=$o;pacote='';contexto="Projeto importado ($tipo).";copiar=$(if($tipo -eq 'mod'){@('src','gradle','build.gradle','settings.gradle','gradle.properties','gradlew','gradlew.bat')+@(if(Test-Path -LiteralPath "$o\libs"){'libs'})}else{@('*')})}
     if($tipo -eq 'mod'){ $jdk=Get-JdkMod; if($jdk){ $novo|Add-Member compilar @{java=$jdk;programa='gradlew.bat';args='--offline --no-daemon --console=plain compileJava'} } }
     Save-ListaProjetos "IMPORTOU projeto $id ($tipo) de $o (a pasta original nao foi copiada nem alterada)" { $script:lista=@($script:lista)+$novo }; return @{id=$id;pasta=$o} }
   'POST projeto/astra' { if(@($script:lista|Where-Object{$_.tipo -eq 'astra'}).Count){ return @{id='astra';ja=$true} }
     $novo=[pscustomobject]@{id='astra';nome='Melhorar a Astra';tipo='astra';pasta=$PSScriptRoot;pacote='';contexto='Codigo da propria Astra: app.html/app.js (interface), nucleo.js/forja.js/executor.js (nucleo), painel.js, testes.js. A IA muda so a copia; .ps1/.cs/.cmd ficam fora do alcance dela. Teste com Rodar testes da copia antes de aplicar.';copiar=@('app.html','app.js','nucleo.js','forja.js','executor.js','painel.html','painel.js','testes.html','testes.js','testes-modelo.js','LEIA-ME.md')}
     Save-ListaProjetos 'CRIOU o projeto Melhorar a Astra (copia do proprio codigo)' { $script:lista=@($script:lista)+$novo }; return @{id='astra'} }
   # Novo projeto de jogo: copia jogos3d\modelo-godot para EclipseLink-src\projetos\<id> e registra em projetos.json (guardando antes uma copia do json).
   'POST projeto' { $nome=([string]$d.nome).Trim(); if($nome.Length -lt 2 -or $nome.Length -gt 40 -or $nome -match '[\\/:*?"<>|]'){Stop-Pedido 400 'nome invalido: de 2 a 40 letras, sem \ / : * ? " < > |'}; $tipo=[string]$d.tipo; if($tipo -cin 'mod','animacao'){ $id=New-IdProjeto $nome; $dest="$EL\projetos\$id"; if(Test-Path -LiteralPath $dest){Stop-Pedido 409 "a pasta projetos\$id ja existe"}; New-Item -ItemType Directory -Force "$EL\projetos"|Out-Null
       if($tipo -eq 'mod'){ $mod="$EL\modelos\modelo-mod-forge"; if(-not(Test-Path -LiteralPath $mod)){Stop-Pedido 404 'modelo de mod nao encontrado'}; $mid=($id -replace '[^a-z0-9]',''); if($mid.Length -lt 2 -or $mid -match '^\d'){$mid="mod$mid"}; Copy-Item -LiteralPath $mod -Destination $dest -Recurse
         Rename-Item -LiteralPath "$dest\src\main\java\com\MODID" -NewName $mid; foreach($f in @(Get-ChildItem -LiteralPath $dest -Recurse -File|Where-Object{$_.Extension -in '.java','.toml','.gradle','.mcmeta'})){ $t=[IO.File]::ReadAllText($f.FullName,$u); [IO.File]::WriteAllText($f.FullName,$t.Replace('MODID',$mid).Replace('NOME',($nome -replace '["''\\]','')),$u) }
         $novo=[pscustomobject]@{id=$id;nome=$nome;tipo='mod';pasta=$dest;pacote="com.$mid";contexto="Mod Forge 1.20.1 (Java 17), modid $mid. Classe principal em src/main/java/com/$mid/ModPrincipal.java.";copiar=@('src','gradle','build.gradle','settings.gradle','gradle.properties','gradlew','gradlew.bat')}; $jdk=Get-JdkMod; if($jdk){ $novo|Add-Member compilar @{java=$jdk;programa='gradlew.bat';args='--offline --no-daemon --console=plain compileJava'} } }
       else{ New-Item -ItemType Directory $dest|Out-Null; [IO.File]::WriteAllText("$dest\DOCUMENTO.md","# $nome`n`nAnimacao 2D criada na Astra. Abra no Animation Studio 2D e salve o projeto (.json) nesta pasta.`n",$u); $novo=[pscustomobject]@{id=$id;nome=$nome;tipo='animacao';pasta=$dest;pacote='';contexto='Animacao 2D do Animation Studio 2D.';copiar=@('*')} }
       Save-ListaProjetos "CRIOU projeto $id ($tipo) em $dest" { $script:lista=@($script:lista)+$novo }; return @{id=$id;pasta=$dest} }; 
if($tipo -cnotin 'godot','roblox'){Stop-Pedido 400 'tipo de projeto invalido'}
     $id=($nome.ToLower().Normalize([Text.NormalizationForm]::FormD) -replace '\p{Mn}','' -replace '[^a-z0-9]+','-').Trim('-'); if(-not $id -or @($script:lista|Where-Object{$_.id -eq $id}).Count){Stop-Pedido 409 'ja existe um projeto com esse nome'}
     $mod=$(if($tipo -eq 'roblox'){"$EL\roblox\modelo-roblox"}else{"$EL\jogos3d\modelo-godot"}); $dest="$EL\projetos\$id"; if(-not(Test-Path -LiteralPath $mod)){Stop-Pedido 404 "modelo nao encontrado: $mod"}; if(Test-Path -LiteralPath $dest){Stop-Pedido 409 "a pasta projetos\$id ja existe"}
     New-Item -ItemType Directory -Force "$EL\projetos"|Out-Null; Copy-Item -LiteralPath $mod -Destination $dest -Recurse
     if($tipo -eq 'roblox'){ $pg="$dest\default.project.json"; [IO.File]::WriteAllText($pg,([IO.File]::ReadAllText($pg,$u) -replace '"name": "[^"]*"',('"name": "'+($nome -replace '["\\]','')+'"')),$u); [IO.File]::WriteAllText("$dest\DOCUMENTO.md",([IO.File]::ReadAllText("$dest\DOCUMENTO.md",$u) -replace '^# [^\r\n]*',"# $nome"),$u) }else{
     $pg="$dest\project.godot"; [IO.File]::WriteAllText($pg,([IO.File]::ReadAllText($pg,$u) -replace 'config/name="[^"]*"',('config/name="'+$nome.Replace('"','')+'"')),$u)
     [IO.File]::WriteAllText("$dest\DOCUMENTO.md","# $nome`n`nDocumento do jogo: ideia, personagens, regras e fases. Escreva aqui; a Astra le este arquivo para entender o projeto.`n`nCriado em $(Get-Date -Format 'dd/MM/yyyy') a partir do modelo do jogo minimo (andar, pular, coletar, plataformas).`n",$u) }
     Copy-Item -LiteralPath $Projetos -Destination "$Dados\projetos-$(Get-Date -Format 'yyyyMMdd-HHmmss').json"
     # Roblox: "compilar" = roblox\rodar.ps1 verificar (analise + testes), para a autonomia se corrigir com os erros.
     $novo=$(if($tipo -eq 'roblox'){ [pscustomobject]@{id=$id;nome=$nome;tipo='roblox';pasta=$dest;pacote='';contexto='Jogo Roblox em Luau (Rojo). Mapa em src/compartilhado/Mapa.luau (Mapa.Config), regras multiplayer em src/compartilhado/Regras.luau (so o servidor decide pontos), servidor em src/servidor, cliente em src/cliente, testes em testes/rodar.luau. Proibido: HttpService, loadstring, MarketplaceService. Veja DOCUMENTO.md.';copiar=@('*');compilar=[pscustomobject]@{programa="$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe";args="-NoProfile -ExecutionPolicy Bypass -File `"$EL\roblox\rodar.ps1`" -Acao verificar -Projeto ."}} }
       else{ [pscustomobject]@{id=$id;nome=$nome;tipo='godot';pasta=$dest;pacote='';contexto='Jogo 3D em Godot 4.8 (GDScript). Modelos 3D gerados por scripts do Blender em blender\*.py. Veja DOCUMENTO.md.';copiar=@('*')} })
     $script:lista=@($script:lista)+$novo; [IO.File]::WriteAllText($Projetos,(ConvertTo-Json -InputObject @($script:lista) -Depth 6),$u); Write-Registro "CRIOU projeto $id em $dest"; return @{id=$id;pasta=$dest} }
   'POST compilar' { $p=Get-Projeto $d.p; if(-not $p.compilar){Stop-Pedido 400 'este projeto nao tem comando de compilacao'}; if($script:job -and -not $script:job.p.HasExited){Stop-Pedido 409 'ja ha uma compilacao em andamento'}
     if($script:job){ $x=@(Get-Process java -ErrorAction SilentlyContinue|Where-Object{ try{$_.StartTime -ge $script:job.t}catch{$false} }); if($x.Count){ $x|Wait-Process -Timeout 10 -ErrorAction SilentlyContinue } }   # o Gradle anterior pode ainda estar fechando
     $rec=Get-Recursos; if($rec.jogo -and $p.tipo -ne 'roblox'){Stop-Pedido 409 'ha um Java aberto; a compilacao espera para nao atrapalhar o jogo nem os testes'}; if($rec.ramLivre -lt $(if($p.tipo -eq 'roblox'){1GB}else{4GB})){Stop-Pedido 409 'menos de 4 GB de RAM livres'}
     $r=Get-Raiz $p 'area'; $log="$Dados\compilacao-$($p.id).txt"; if($p.compilar.java){ if(-not(Test-Path -LiteralPath (Join-Path $p.compilar.java $(if($IsMacOS){'bin/java'}else{'bin\java.exe'})))){Stop-Pedido 400 'o Java configurado em projetos.json nao existe'}; $env:JAVA_HOME=$p.compilar.java }; $prog=$(if([IO.Path]::IsPathRooted([string]$p.compilar.programa)){[string]$p.compilar.programa}else{Join-Path $r $p.compilar.programa}); $pr=Start-Process -FilePath $prog -ArgumentList $p.compilar.args -WorkingDirectory $r -WindowStyle Hidden -RedirectStandardOutput $log -RedirectStandardError "$log.erros" -PassThru; $null=$pr.Handle
     $script:job=@{p=$pr;log=$log;nome="compilar $($p.id)";cancelado=$false;t=Get-Date}; Write-Registro "INICIOU compilar $($p.id) PID $($pr.Id)"; return @{ok=$true} }
   'GET trabalho' { if(-not $script:job){return @{estado='nenhum'}}; $j=$script:job; if(-not $j.p.HasExited -and ((Get-Date)-$j.t).TotalMinutes -gt 15){Stop-Trabalho}; if(-not $j.p.HasExited){return @{estado='rodando';segundos=[int]((Get-Date)-$j.t).TotalSeconds}}
     $t=''; foreach($f in $j.log,"$($j.log).erros"){ if(Test-Path -LiteralPath $f){$fs=[IO.File]::Open($f,'Open','Read','ReadWrite, Delete'); try{ $t+=(New-Object IO.StreamReader($fs,[Text.Encoding]::Default)).ReadToEnd()+"`n" }finally{ $fs.Close() }} }; return @{estado=$(if($j.cancelado){'cancelado'}else{'terminou'});codigo=$j.p.ExitCode;texto=$t} }
   # Image Studio: ComfyUI portatil (ferramentas\comfyui-*), so neste computador (127.0.0.1:8188, --offline, sem complementos). Imagens em dados\imagens.
   'GET imagem' { $c=Get-Comfy; $m=@(Get-ChildItem "$($c.dir)\ComfyUI\models\checkpoints\*.safetensors" -ErrorAction SilentlyContinue | ForEach-Object Name)
     $im=@(Get-ChildItem "$Dados\imagens\*.png" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 12 | ForEach-Object Name)
     return @{instalado=[bool]$c.exe;modelos=$m;ligado=(Test-Comfy);iniciando=[bool]($script:comfy -and -not $script:comfy.HasExited);imagens=$im} }
   'POST imagem/ligar' { $c=Get-Comfy; if(-not $c.exe){Stop-Pedido 404 'ComfyUI nao encontrado em ferramentas'}; if(Test-Comfy){return @{ok=$true}}; if($script:comfy -and -not $script:comfy.HasExited){return @{ok=$true}}
     try{ foreach($x in @((Invoke-RestMethod 'http://127.0.0.1:11434/api/ps' -TimeoutSec 3).models)){ $null=Invoke-RestMethod 'http://127.0.0.1:11434/api/generate' -Method Post -Body (@{model=$x.name;keep_alive=0}|ConvertTo-Json) -TimeoutSec 10 } }catch{}   # a IA de texto solta a memoria
     Start-Sleep 2; if((Get-Recursos).ramLivre -lt 5GB){Stop-Pedido 409 'menos de 5 GB de RAM livres; feche jogos e programas pesados'}
     New-Item -ItemType Directory -Force "$Dados\imagens"|Out-Null; $dir=$c.dir; $log="$Dados\comfyui.txt"
     $script:comfy=Start-Process -FilePath $c.exe -ArgumentList "-s ComfyUI\main.py --windows-standalone-build --listen 127.0.0.1 --port 8188 --disable-auto-launch --offline --disable-all-custom-nodes --disable-dynamic-vram --fp8_e4m3fn-unet --fp8_e4m3fn-text-enc --cache-none --disable-pinned-memory --output-directory `"$Dados\imagens`"" -WorkingDirectory $dir -WindowStyle Hidden -RedirectStandardOutput $log -RedirectStandardError "$log.erros" -PassThru; $null=$script:comfy.Handle
     Write-Registro "LIGOU ComfyUI PID $($script:comfy.Id)"; return @{ok=$true} }
   'POST imagem/desligar' { Stop-Comfy; return @{ok=$true} }
   'POST imagem/gerar' { if(-not(Test-Comfy)){Stop-Pedido 409 'o motor de imagens ainda nao esta ligado'}; $c=Get-Comfy; $mod=[string]$d.modelo; if(-not $mod -or $mod -match '[\\/]' -or -not(Test-Path -LiteralPath "$($c.dir)\ComfyUI\models\checkpoints\$mod")){Stop-Pedido 400 'modelo invalido'}
     $txt=([string]$d.texto).Trim(); if($txt.Length -lt 2 -or $txt.Length -gt 1500){Stop-Pedido 400 'descreva a imagem (ate 1500 letras)'}; $neg=([string]$d.negativo); if($neg.Length -gt 1000){Stop-Pedido 400 'texto negativo grande demais'}
     $w=[int]$d.largura; $h=[int]$d.altura; if($w -lt 512 -or $w -gt 1536 -or $h -lt 512 -or $h -gt 1536 -or $w % 64 -or $h % 64){Stop-Pedido 400 'tamanho invalido'}; $st=[int]$d.passos; if($st -lt 4 -or $st -gt 50){Stop-Pedido 400 'passos de 4 a 50'}
     $se=[long]$d.semente; if($se -lt 0){ $se=Get-Random -Minimum 0 -Maximum 2147483647 }; if((Get-Recursos).ramLivre -lt 2GB){Stop-Pedido 409 'menos de 2 GB de RAM livres'}
     $wf=@{'4'=@{class_type='CheckpointLoaderSimple';inputs=@{ckpt_name=$mod}};'5'=@{class_type='EmptyLatentImage';inputs=@{width=$w;height=$h;batch_size=1}};'6'=@{class_type='CLIPTextEncode';inputs=@{text=$txt;clip=@('4',1)}};'7'=@{class_type='CLIPTextEncode';inputs=@{text=$neg;clip=@('4',1)}}
       '3'=@{class_type='KSampler';inputs=@{seed=$se;steps=$st;cfg=6.5;sampler_name='dpmpp_2m';scheduler='karras';denoise=1;model=@('4',0);positive=@('6',0);negative=@('7',0);latent_image=@('5',0)}};'8'=@{class_type='VAEDecode';inputs=@{samples=@('3',0);vae=@('4',2)}};'9'=@{class_type='SaveImage';inputs=@{filename_prefix='astra';images=@('8',0)}}}
     $r=Invoke-RestMethod 'http://127.0.0.1:8188/prompt' -Method Post -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes((@{prompt=$wf;client_id='astra'}|ConvertTo-Json -Depth 8 -Compress))) -TimeoutSec 15
     Write-Registro "IMAGEM pedida $($r.prompt_id) ${w}x$h $st passos semente $se"; return @{id=[string]$r.prompt_id;semente=$se} }
   'GET imagem/ver' { if(-not(Test-Comfy)){Stop-Pedido 409 'o motor de imagens desligou'}; if((Get-Recursos).ramLivre -lt 500MB){ try{ $null=Invoke-RestMethod 'http://127.0.0.1:8188/interrupt' -Method Post -TimeoutSec 5 }catch{}; Write-Registro 'IMAGEM interrompida: RAM livre abaixo de 500 MB'; Stop-Pedido 409 'interrompi: a memoria do aparelho acabou (o modelo e grande demais para a RAM livre)' } $id=[string]$arg.id; if($id -notmatch '^[\w-]{8,64}$'){Stop-Pedido 400 'id invalido'}
     $h=Invoke-RestMethod "http://127.0.0.1:8188/history/$id" -TimeoutSec 10; $x=$h.$id; if(-not $x){ $f=Invoke-RestMethod 'http://127.0.0.1:8188/queue' -TimeoutSec 10; return @{pronto=$false;fila=@($f.queue_pending).Count;rodando=@($f.queue_running).Count} }
     if($x.status.status_str -eq 'error'){ return @{pronto=$true;erro=(($x.status.messages|ForEach-Object{ ($_|ConvertTo-Json -Compress -Depth 4) }) -join ' ').Substring(0,[Math]::Min(600,(($x.status.messages|ForEach-Object{ ($_|ConvertTo-Json -Compress -Depth 4) }) -join ' ').Length))} }
     $n=[string]$x.outputs.'9'.images[0].filename; return @{pronto=$true;nome=$n;dados=(Get-Imagem $n)} }
   'GET imagem/abrir' { return @{nome=[string]$arg.nome;dados=(Get-Imagem ([string]$arg.nome))} }
   # Controle autonomo local (controle\controle.ps1): permissoes, parada, metricas ao vivo, tela/visao, jogar-teste e ciclo. So em copias.
   'GET controle' { $cd="$Dados\controle"; $aut=$null; if(Test-Path "$cd\autorizacao.json"){ $aut=[IO.File]::ReadAllText("$cd\autorizacao.json",$u)|ConvertFrom-Json; if([datetime]$aut.ate -lt (Get-Date)){ $aut=$null } }
     $viv=$null; if(Test-Path "$cd\ao-vivo.json"){ $viv=[IO.File]::ReadAllText("$cd\ao-vivo.json",$u)|ConvertFrom-Json }
     $lg=@(); if(Test-Path "$cd\acoes.log"){ $lg=@(Get-Content "$cd\acoes.log" -Tail 15 -Encoding UTF8|ForEach-Object{"$_"}) }; $sa=''; if($script:ctl -and (Test-Path -LiteralPath $script:ctl.log)){ $fs=[IO.File]::Open($script:ctl.log,'Open','Read','ReadWrite, Delete'); try{ $sa=(New-Object IO.StreamReader($fs,[Text.Encoding]::Default)).ReadToEnd() }finally{ $fs.Close() } }
     return @{parada=(Test-Path "$cd\PARAR");autorizacao=$aut;aoVivo=$viv;log=$lg;rodando=[bool]($script:ctl -and -not $script:ctl.p.HasExited);tarefa=$(if($script:ctl){$script:ctl.nome}else{''});saida=$sa} }
   'POST controle' { $op=[string]$d.op; $cs="$PSScriptRoot\controle\controle.ps1"; $a=@()
     switch($op){ 'autorizar'{ $ap=@($d.apps|Where-Object{ $_ -cin 'godot','minecraft','modrinth','roblox' }); if(-not $ap.Count){Stop-Pedido 400 'escolha ao menos um app'}; $mi=[math]::Max(5,[math]::Min(120,[int]$d.minutos)); $a=@('autorizar','-Apps',($ap -join ','),'-Minutos',$mi); if($d.entrada){$a+='-Entrada'} }
       {$_ -cin 'revogar','liberar','metricas','parar'}{ $a=@($op) }
       {$_ -cin 'tela','visao'}{ if($d.app -cnotin 'godot','minecraft','roblox'){Stop-Pedido 400 'app invalido'}; $a=@($op,'-App',$d.app) }
       {$_ -cin 'jogar-teste','ciclo','abrir'}{ $p=Get-Projeto $d.p; $ar=Get-Area $p; if(-not(Test-Path -LiteralPath $ar)){Stop-Pedido 409 'crie a copia de trabalho antes (Alteracoes)'}; $a=@($op,'-Projeto',$ar,'-EhCopia'); if($op -eq 'abrir'){ $a+=@('-App',$(if($p.tipo -eq 'roblox'){'roblox'}else{'godot'})) }; if($op -eq 'ciclo' -and $d.ia){ $a+=@('-Corretor','ia') } }
       {$_ -ceq 'abrir-minecraft'}{ $a=@('abrir','-App','minecraft') }
       default { Stop-Pedido 400 'operacao invalida' } }
     $rapida=$op -cin 'autorizar','revogar','liberar','metricas','parar'
     if($rapida){ $o=@(& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $cs @a 2>&1|ForEach-Object{"$_"}); if($op -eq 'parar' -and $script:ctl -and -not $script:ctl.p.HasExited){ & "$env:SystemRoot\System32\taskkill.exe" /PID $script:ctl.p.Id /T /F | Out-Null }; Write-Registro "CONTROLE $op"; return @{texto=($o -join "`n")} }
     if($script:ctl -and -not $script:ctl.p.HasExited){Stop-Pedido 409 'ja ha uma tarefa do controle rodando'}
     $lgf="$Dados\controle\tarefa.txt"; $ar2=($a|ForEach-Object{ if("$_" -match '\s'){"`"$_`""}else{"$_"} }) -join ' '
     $pr=Start-Process -FilePath powershell.exe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$cs`" $ar2" -RedirectStandardOutput $lgf -RedirectStandardError "$lgf.erros" -WindowStyle Hidden -PassThru
     $script:ctl=@{p=$pr;log=$lgf;nome=$op}; Write-Registro "CONTROLE iniciou $op PID $($pr.Id)"; return @{ok=$true} }
   'POST parar' { if(Test-Path "$PSScriptRoot\controle\controle.ps1"){ $null=& powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\controle\controle.ps1" parar 2>&1 }; if($script:ctl -and -not $script:ctl.p.HasExited){ & "$env:SystemRoot\System32\taskkill.exe" /PID $script:ctl.p.Id /T /F | Out-Null }; Stop-Trabalho; if(Test-Comfy){ try{ $null=Invoke-RestMethod 'http://127.0.0.1:8188/interrupt' -Method Post -TimeoutSec 5 }catch{} }; return @{ok=$true} }
   'POST encerrar' { Stop-Trabalho; $script:fim=Get-Date; return @{ok=$true} }
   # Autonomia (autonomia\api.js via servidor-auto.ps1): planejar, executar, testar, autocorrigir e recuperar tarefas na COPIA de trabalho. Aplicar ao original continua em Alteracoes (aprovacao, backup, desfazer).
   'GET auto' { return (Invoke-Auto ([pscustomobject]@{op='estado'})) }
   'POST auto' { return (Invoke-Auto $d) }
   # Projeto "Otimizar os Estudios": copia do codigo do estudio-2d (tipo estudio: a IA muda so .js/.html/.css/.md/.json/.txt na copia; testes e scripts ficam fora do alcance dela).
   'POST projeto/estudio' { if(@($script:lista|Where-Object{$_.id -eq 'estudio2d'}).Count){ return @{id='estudio2d';ja=$true} }
     $pe="$EL\estudio-2d"; if(-not(Test-Path -LiteralPath $pe -PathType Container)){Stop-Pedido 404 'a pasta estudio-2d nao foi encontrada'}
     $arq=@(Get-ChildItem -LiteralPath $pe -File|Where-Object{ $_.Name -match '\.(js|html|css|md)$' -and $_.Name -notmatch '^teste' }|ForEach-Object Name)
     $novo=[pscustomobject]@{id='estudio2d';nome='Otimizar os Estudios (2D)';tipo='estudio';pasta=$pe;pacote='';contexto='Codigo do Animation Studio 2D (estudio-2d). A IA muda so a copia; testes e scripts ficam fora do alcance dela.';copiar=$arq}
     Save-ListaProjetos 'CRIOU o projeto Otimizar os Estudios (copia do estudio-2d)' { $script:lista=@($script:lista)+$novo }; return @{id='estudio2d'} }
   default { Stop-Pedido 404 'rota desconhecida' }
  } }

try{ . "$PSScriptRoot\servidor-auto.ps1" }catch{ Write-Registro "autonomia indisponivel: $($_.Exception.Message)" }
$tipos=@{'.js'='text/javascript; charset=utf-8';'.html'='text/html; charset=utf-8'}
$estaticos=@('nucleo.js','forja.js','executor.js','painel.js','app.html','app.js','autonomia-ui.js','atualizacao-ui.js','testes.js','testes-modelo.js','testes.html')
$l=New-Object Net.HttpListener; $l.Prefixes.Add("http://localhost:$Porta/"); $l.Start(); Write-Registro "ABRIU painel na porta $Porta"; "Painel da Astra: http://localhost:$Porta/"
# Antes fechava $Minutos depois de abrir, mesmo em uso (a pagina aberta ficava com ERR_CONNECTION_REFUSED). Agora conta so o tempo sem uso;
# 0 = sem limite. Com -Pai (o Astra.exe), fecha junto com a janela do app.
$espera={ if($Minutos -le 0){[datetime]::MaxValue}else{(Get-Date).AddMinutes($Minutos)} }; $fim=& $espera
$pp=$null; if($Pai -gt 0){ $pp=Get-Process -Id $Pai -ErrorAction SilentlyContinue; if(-not $pp){ Write-Registro 'o app que abriu o servidor ja fechou'; $l.Stop(); return } }
try{ while((Get-Date) -lt $fim){ $a=$l.BeginGetContext($null,$null); while(-not $a.AsyncWaitHandle.WaitOne(500)){ if((Get-Date) -ge $fim -or ($pp -and $pp.HasExited)){return} }
  $c=$l.EndGetContext($a); $q=$c.Request; $s=$c.Response; $fim=& $espera
  try{
    $s.Headers.Add('X-Content-Type-Options','nosniff'); $s.Headers.Add('Cache-Control','no-store'); $s.Headers.Add('X-Frame-Options','DENY')
    $aval=$(if($q.Url.AbsolutePath -ceq '/testes.html'){"script-src 'self' 'unsafe-eval'; "}else{''}); $s.Headers.Add('Content-Security-Policy',"default-src 'self'; ${aval}connect-src 'self' http://127.0.0.1:11434; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'")
    $n=$q.Url.AbsolutePath.TrimStart('/'); if(-not $n){$n='app.html'}
    if($n.StartsWith('api/')){
      $s.ContentType='application/json; charset=utf-8'
      try{ if($q.Headers['X-Astra'] -cne $chave){Stop-Pedido 403 'chave ausente'}; $corpo=''; if($q.HasEntityBody){ if($q.ContentLength64 -gt 64MB){Stop-Pedido 413 'pedido grande demais'}; $rd=New-Object IO.StreamReader($q.InputStream,$u); $corpo=$rd.ReadToEnd() }
        $r=Invoke-Rota $q $corpo }catch{ $k=$_.Exception.Data['c']; if($k){$s.StatusCode=$k;$m=$_.Exception.Message}else{$s.StatusCode=500;$m='erro interno: '+$_.Exception.Message;Write-Registro $m}; $r=@{erro=$m} }
      if($r -is [string]){$o=$r}else{$o=ConvertTo-Json -InputObject $r -Depth 6 -Compress}
    }elseif($n -eq 'favicon.ico' -or $n -eq 'astra.ico'){ $x="$PSScriptRoot\astra.ico"; if(Test-Path -LiteralPath $x){ $s.ContentType='image/x-icon'; $y=[IO.File]::ReadAllBytes($x); $s.OutputStream.Write($y,0,$y.Length); continue }else{ $s.StatusCode=404; $o='' }
    }elseif($n -eq 'central/index.html'){ $x="$PSScriptRoot\central\index.html"; if(Test-Path -LiteralPath $x){
        # As 6 abas antigas (Eclipse 0.11.0). Scripts embutidos sao do proprio arquivo; nada sai deste aparelho, e captura de tela, camera e microfone ficam negados ate a autorizacao.
        $s.Headers.Set('X-Frame-Options','SAMEORIGIN'); $s.Headers.Set('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' http://127.0.0.1:11434$(if(Test-Path -LiteralPath "$PSScriptRoot\central\astral-liberado.txt"){' http://*:8765'}); frame-ancestors 'self'"); $s.Headers.Set('Permissions-Policy','display-capture=(), camera=(), microphone=(), geolocation=(), usb=(), serial=(), bluetooth=(), hid=()')
        $s.ContentType='text/html; charset=utf-8'; $o=[IO.File]::ReadAllText($x,$u) }else{ $s.StatusCode=404; $o='Central nao montada: rode montar-central.ps1' }
    }elseif($n -eq 'estudio-2d/puppets-baixados/lista.json'){
        # Puppets ja baixados (EclipseLink-src\puppets-baixados\<personagem>\*.fla): so leitura, para a biblioteca do Estudio 2D.
        $pb="$EL\puppets-baixados"; $pl=@(); if(Test-Path -LiteralPath $pb){ $pl=@(Get-ChildItem -LiteralPath $pb -Directory|ForEach-Object{ $pa=$_.Name; @{pasta=$pa;arquivos=@(Get-ChildItem -LiteralPath $_.FullName -File|Where-Object{$_.Extension -in '.fla','.png','.svg'}|ForEach-Object{ @{nome=$_.Name;bytes=$_.Length} })} }) }
        $s.ContentType='application/json; charset=utf-8'; $o=ConvertTo-Json -InputObject @{pastas=$pl} -Depth 5 -Compress
    }elseif($n -match '^estudio-2d/puppets-baixados/([\w.-]+)/([\w .()+-]+\.(fla|png|svg))$'){ $x=[IO.Path]::GetFullPath("$EL\puppets-baixados\$($Matches[1])\$($Matches[2])")
        if($x.StartsWith("$EL\puppets-baixados\",[StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $x -PathType Leaf)){ $s.ContentType=$(switch($Matches[3]){'png'{'image/png'}'svg'{'image/svg+xml'}default{'application/octet-stream'}}); $y=[IO.File]::ReadAllBytes($x); $s.OutputStream.Write($y,0,$y.Length); continue }else{ $s.StatusCode=404; $o='nao encontrado' }
    }elseif($n -match '^astra-copia/([\w.-]+\.(html|js))$'){ $x="$Dados\areas\astra\$($Matches[1])"; if(Test-Path -LiteralPath $x -PathType Leaf){
        # Melhorar a Astra: a copia do proprio codigo roda os testes num quadro isolado (mesma chave; a copia nao fala com outro servidor alem deste e do Ollama).
        $s.Headers.Set('X-Frame-Options','SAMEORIGIN'); $s.Headers.Set('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-eval'; connect-src 'self' http://127.0.0.1:11434; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'self'"); $s.ContentType=$tipos[[IO.Path]::GetExtension($x)]; $o=[IO.File]::ReadAllText($x,$u); if($x.EndsWith('.html')){$o=$o.Replace('__CHAVE__',$chave)} }else{ $s.StatusCode=404; $o='nao encontrado' }
    }elseif($n -match '^estudio-2d/([\w.-]+\.(html|js))$'){ $x="$EL\estudio-2d\$($Matches[1])"; if(Test-Path -LiteralPath $x -PathType Leaf){ $s.Headers.Set('X-Frame-Options','SAMEORIGIN'); $s.Headers.Set('Content-Security-Policy',"default-src 'self'; connect-src 'self' data: http://127.0.0.1:11434; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src data: blob:; frame-ancestors 'self'"); $s.ContentType=$tipos[[IO.Path]::GetExtension($x)]; $o=[IO.File]::ReadAllText($x,$u) }else{ $s.StatusCode=404; $o='nao encontrado' }
    }elseif($n -eq 'painel.html' -or $estaticos -ccontains $n){ $s.ContentType=$tipos[[IO.Path]::GetExtension($n)]; $o=[IO.File]::ReadAllText("$PSScriptRoot\$n",$u); if($n.EndsWith('.html')){$o=$o.Replace('__CHAVE__',$chave)}
    }else{ $s.StatusCode=404; $o='nao encontrado' }
    $x=$u.GetBytes([string]$o); $s.OutputStream.Write($x,0,$x.Length)
  }catch{ try{Write-Registro "falha de conexao: $($_.Exception.Message)"}catch{} }finally{ try{$s.Close()}catch{} } }
}finally{ Stop-Trabalho; Stop-Comfy; $l.Stop(); Write-Registro 'FECHOU painel' }
