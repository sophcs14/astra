$ErrorActionPreference='Stop'; $s=$PSScriptRoot; $dl="$s\pacotes"; New-Item -ItemType Directory -Force $dl | Out-Null
Add-Type -AssemblyName System.IO.Compression,System.IO.Compression.FileSystem
function New-Pkg($zip,$items,[bool]$unix){
 if(Test-Path $zip){throw "já existe, não será substituído: $zip"}
 $a=[IO.Compression.ZipFile]::Open($zip,'Create'); $src=@()
 try{ foreach($i in $items){ $e=$a.CreateEntry($i.n,'Optimal'); if($unix){ $e.ExternalAttributes=[BitConverter]::ToInt32([BitConverter]::GetBytes([uint32]$(if($i.x){0x81ED0000L}else{0x81A40000L})),0) }
  $o=$e.Open(); $f=[IO.File]::OpenRead($i.p); $f.CopyTo($o); $f.Close(); $o.Close() } } finally{$a.Dispose()}
 if($unix){ # "criado por" = Unix, para o macOS respeitar as permissoes
  $b=[IO.File]::ReadAllBytes($zip); $k=$b.Length-22; while([BitConverter]::ToUInt32($b,$k) -ne 0x06054b50){$k--}
  $n=[BitConverter]::ToUInt16($b,$k+10); $q=[BitConverter]::ToInt32($b,$k+16)
  for($j=0;$j -lt $n;$j++){ if([BitConverter]::ToUInt32($b,$q) -ne 0x02014b50){throw 'zip'}; $b[$q+5]=3; $q+=46+[BitConverter]::ToUInt16($b,$q+28)+[BitConverter]::ToUInt16($b,$q+30)+[BitConverter]::ToUInt16($b,$q+32) }
  [IO.File]::WriteAllBytes($zip,$b) }
 # confere: cada arquivo do ZIP igual ao original
 $r=[IO.Compression.ZipFile]::OpenRead($zip); $h=[Security.Cryptography.SHA256]::Create()
 try{ if($r.Entries.Count -ne $items.Count){throw 'contagem'}; foreach($i in $items){ $st=$r.GetEntry($i.n).Open(); $x=[BitConverter]::ToString($h.ComputeHash($st)).Replace('-',''); $st.Close(); if($x -ne (Get-FileHash $i.p).Hash){throw "difere: $($i.n)"} } } finally{$r.Dispose()}
 "$([IO.Path]::GetFileName($zip)): $($items.Count) arquivos conferidos, $((Get-Item $zip).Length) bytes, SHA-256 $((Get-FileHash $zip).Hash)" }
# só empacota o que passou nos testes: tudo tem de bater com o manifesto
$rev="$s\build\v130"; foreach($l in (Get-Content "$rev\MANIFESTO.txt" -Encoding utf8 | Select-Object -Skip 1)){ $h0,$n0=$l -split '  ',2; if((Get-FileHash "$s\$n0").Hash -ne $h0){ throw "mudou depois dos testes: $n0" } }
$v='Eclipse-0.11.0-Mac'; $docs='RELATORIO-TESTES.txt','TESTE-COM-O-MACBOOK.txt'
$m="$s\build\$v"; $it=@(@{n="$v/instalar.sh";p="$s\pkg-mac\instalar.sh";x=$true},@{n="$v/INSTALAR.txt";p="$s\pkg-mac\INSTALAR.txt"}); foreach($d in $docs){ $it+=@{n="$v/$d";p="$s\$d"} }
Get-ChildItem $m -Recurse -File | ForEach-Object { $it+=@{n="$v/"+$_.FullName.Substring($m.Length+1).Replace('\','/');p=$_.FullName;x=($_.Directory.Name -eq 'MacOS')} }
New-Pkg "$dl\$v.zip" $it $true
$w=@(@{n='Astral.exe';p="$rev\Astral.exe"},@{n='LEIA-ME.txt';p="$s\pkg-astral\LEIA-ME.txt"}); foreach($d in $docs){ $w+=@{n=$d;p="$s\$d"} }
Get-ChildItem "$s\astral\*.cs" | ForEach-Object { $w+=@{n="codigo-fonte/astral/$($_.Name)";p=$_.FullName} }
foreach($f in 'build-astral.ps1','meter/build-meter.ps1','meter/eclipse-meter-forge-1.20.1.jar','meter/src/local/eclipse/meter/EclipseMeter.java','meter/src/local/eclipse/meter/GameContext.java','meter/res/META-INF/mods.toml','meter/res/pack.mcmeta'){ $w+=@{n="codigo-fonte/$f";p="$s\$($f.Replace('/','\'))"} }
New-Pkg "$dl\Astral-1.3.0-Windows.zip" $w $false
Get-ChildItem "$dl\$v.zip","$dl\Astral-1.3.0-Windows.zip" | % { "$((Get-FileHash $_.FullName).Hash)  $($_.Name)" } | Out-File "$dl\PACOTES-SHA256.txt" -Encoding utf8