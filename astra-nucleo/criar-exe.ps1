# Gera astra.ico (a orbe roxa da Astra) e compila Astra.exe com o compilador C# que ja vem no Windows (.NET Framework 4.x).
# Nao baixa nada. Guarda o Astra.exe anterior em backup antes de trocar.
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$d=$PSScriptRoot
function New-Orbe([int]$n){
  $b=New-Object Drawing.Bitmap $n,$n; $g=[Drawing.Graphics]::FromImage($b); $g.SmoothingMode='AntiAlias'; $g.Clear([Drawing.Color]::Transparent)
  $m=[int]($n*0.06); $r=New-Object Drawing.Rectangle $m,$m,($n-2*$m),($n-2*$m)
  $brilho=New-Object Drawing.Drawing2D.GraphicsPath; $brilho.AddEllipse(0,0,$n,$n); $pb=New-Object Drawing.Drawing2D.PathGradientBrush $brilho; $pb.CenterColor=[Drawing.Color]::FromArgb(150,139,92,255); $pb.SurroundColors=@([Drawing.Color]::FromArgb(0,139,92,255)); $g.FillEllipse($pb,0,0,$n,$n)
  $p=New-Object Drawing.Drawing2D.GraphicsPath; $p.AddEllipse($r); $gb=New-Object Drawing.Drawing2D.PathGradientBrush $p
  $gb.CenterPoint=New-Object Drawing.PointF ([float]($n*0.38)),([float]($n*0.33))
  $gb.CenterColor=[Drawing.Color]::FromArgb(255,255,255,255)
  $bl=New-Object Drawing.Drawing2D.ColorBlend 4; $bl.Colors=@([Drawing.Color]::FromArgb(255,42,22,96),[Drawing.Color]::FromArgb(255,123,77,255),[Drawing.Color]::FromArgb(255,201,168,255),[Drawing.Color]::White); $bl.Positions=@([single]0,[single]0.45,[single]0.82,[single]1); $gb.InterpolationColors=$bl
  $g.FillEllipse($gb,$r); $g.Dispose(); $b }
$tam=@(256,64,48,32,16); $pngs=foreach($n in $tam){ $b=New-Orbe $n; $ms=New-Object IO.MemoryStream; $b.Save($ms,[Drawing.Imaging.ImageFormat]::Png); $b.Dispose(); ,$ms.ToArray() }
$o=New-Object IO.MemoryStream; $w=New-Object IO.BinaryWriter $o; $w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$tam.Count); $pos=6+16*$tam.Count
for($i=0;$i -lt $tam.Count;$i++){ $n=$tam[$i]; $w.Write([byte]($n % 256)); $w.Write([byte]($n % 256)); $w.Write([byte]0); $w.Write([byte]0); $w.Write([uint16]1); $w.Write([uint16]32); $w.Write([uint32]$pngs[$i].Length); $w.Write([uint32]$pos); $pos+=$pngs[$i].Length }
foreach($x in $pngs){ $w.Write($x) }; $w.Flush(); [IO.File]::WriteAllBytes("$d\astra.ico",$o.ToArray()); "astra.ico: $($o.Length) bytes"
$csc="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"; if(-not(Test-Path $csc)){ throw 'compilador C# do Windows nao encontrado' }
if(Test-Path "$d\Astra.exe"){ $bk=Join-Path (Split-Path $d -Parent) ("backup\Astra-exe-"+(Get-Date -Format 'yyyyMMdd-HHmmss')); New-Item -ItemType Directory -Force $bk|Out-Null; Copy-Item "$d\Astra.exe" $bk }
$wv=Join-Path (Split-Path $d -Parent) 'ferramentas\webview2-1.0.4370.26\pacote\lib\net462'; $wl=Join-Path (Split-Path $d -Parent) 'ferramentas\webview2-1.0.4370.26\pacote\runtimes\win-x64\native\WebView2Loader.dll'
foreach($x in "$wv\Microsoft.Web.WebView2.Core.dll","$wv\Microsoft.Web.WebView2.WinForms.dll",$wl){ if((Get-AuthenticodeSignature $x).Status -ne 'Valid'){ throw "assinatura invalida: $x" }; Copy-Item $x $d -Force } # WebView2 SDK oficial da Microsoft (nuget.org), assinatura conferida
& $csc /nologo /codepage:65001 /target:winexe /optimize+ /out:"$d\Astra.exe" /win32icon:"$d\astra.ico" /r:Microsoft.CSharp.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll /platform:x64 "/r:$wv\Microsoft.Web.WebView2.Core.dll" "/r:$wv\Microsoft.Web.WebView2.WinForms.dll" "$d\lancador\Astra.cs" "$d\lancador\JanelaAstra.cs"
if($LASTEXITCODE -ne 0){ throw "a compilacao falhou ($LASTEXITCODE)" }
"Astra.exe: $((Get-Item "$d\Astra.exe").Length) bytes, sha256 $((Get-FileHash "$d\Astra.exe").Hash)"
